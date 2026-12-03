#!/usr/bin/env python3
"""Hubz Story v6 Local 2.5D Depth Map Generator (Depth Anything V2 Small, 0 Credits).

Produces smoothed 8-bit grayscale depth maps (bright = near, dark = far) ready for
HubzV6Engine.tsx <DepthDisplacedPaintedWorld3D />.

Usage:
  python depth_map_gen.py --input bg_giza.png --out bg_giza_depth.png
  python depth_map_gen.py --dir projects/<ep>/remotion/public/art --glob "bg_*.png"
"""

from __future__ import annotations

import argparse
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter


def load_depth_model(model_id: str):
    import torch
    from transformers import AutoImageProcessor, AutoModelForDepthEstimation

    processor = AutoImageProcessor.from_pretrained(model_id)
    model = AutoModelForDepthEstimation.from_pretrained(model_id)
    model.eval()
    return torch, processor, model


def infer_depth_map(
    src_path: Path,
    out_path: Path,
    torch_mod,
    processor,
    model,
    sigma: float = 6.0,
    gamma: float = 0.92,
) -> tuple[int, int, float]:
    t0 = time.time()
    img = Image.open(src_path).convert("RGB")
    inputs = processor(images=img, return_tensors="pt")
    with torch_mod.no_grad():
        pred = model(**inputs).predicted_depth

    pred_resized = torch_mod.nn.functional.interpolate(
        pred.unsqueeze(1),
        size=(img.height, img.width),
        mode="bicubic",
        align_corners=False,
    ).squeeze().cpu().numpy()

    dmin, dmax = float(pred_resized.min()), float(pred_resized.max())
    norm = (pred_resized - dmin) / max(1e-6, dmax - dmin)
    smooth = gaussian_filter(norm, sigma=sigma) if sigma > 0 else norm
    smooth = np.clip(smooth, 0.0, 1.0) ** gamma

    out_path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray((smooth * 255.0).astype(np.uint8)).save(out_path)
    return img.width, img.height, time.time() - t0


def main() -> int:
    ap = argparse.ArgumentParser(description="Generate local Depth Anything V2 depth maps for Hubz v6 Hybrid")
    ap.add_argument("--input", type=Path, default=None, help="Single source backdrop image")
    ap.add_argument("--out", type=Path, default=None, help="Output grayscale PNG path (default: <stem>_depth.png)")
    ap.add_argument("--dir", type=Path, default=None, help="Batch directory containing backdrop images")
    ap.add_argument("--glob", type=str, default="bg_*.png", help="Glob pattern when using --dir")
    ap.add_argument("--model", type=str, default="depth-anything/Depth-Anything-V2-Small-hf")
    ap.add_argument("--sigma", type=float, default=6.0, help="Gaussian edge-smoothing sigma in px (prevents spike tearing)")
    ap.add_argument("--gamma", type=float, default=0.92, help="Depth response gamma curve")
    ap.add_argument("--overwrite", action="store_true")
    args = ap.parse_args()

    pairs: list[tuple[Path, Path]] = []
    if args.input:
        if not args.input.exists():
            print(f"ERROR: Input image not found: {args.input}", file=sys.stderr)
            return 1
        out_p = args.out or args.input.with_name(f"{args.input.stem}_depth.png")
        pairs.append((args.input, out_p))
    elif args.dir:
        for p in sorted(args.dir.glob(args.glob)):
            if p.stem.endswith("_depth"):
                continue
            pairs.append((p, p.with_name(f"{p.stem}_depth.png")))
    else:
        ap.error("Provide --input <file> or --dir <folder>.")

    if not pairs:
        print("No matching images found.", file=sys.stderr)
        return 1

    todo = [(s, o) for s, o in pairs if args.overwrite or not o.exists()]
    if not todo:
        print(f"DEPTH_MAP_SKIP all {len(pairs)} depth maps already exist (use --overwrite to rebuild)")
        return 0

    torch_mod, processor, model = load_depth_model(args.model)
    for src, dst in todo:
        w, h, dt = infer_depth_map(src, dst, torch_mod, processor, model, sigma=args.sigma, gamma=args.gamma)
        print(f"DEPTH_MAP_OK {src.name} -> {dst.name} ({w}x{h}, {dt:.1f}s)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
