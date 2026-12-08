#!/usr/bin/env python3
"""
Generate or edit images via Cloudflare Workers AI FLUX.2 [klein] 4B (Apache-2.0).

Stdlib-only backup image provider for `hubz-story-skill` (free tier: 10,000 Neurons/day,
~80-95 1024x1024 images/day without a credit card). Supports text-to-image and multi-reference
image-to-image (`--ref`, up to 4 input images via `input_image_0`..`input_image_3`).

Env vars (in workspace `.env` or process environment):
    CLOUDFLARE_ACCOUNT_ID=...
    CLOUDFLARE_API_TOKEN=...

Usage:
    python .agents/skills/hubz-story-skill/scripts/cf_flux2_gen.py \
      --prompt "2D cel-shaded white-glove stickman in sunlit Jakarta kitchen" \
      --aspect 16:9 --out art_raw/scene_01.png

    python .agents/skills/hubz-story-skill/scripts/cf_flux2_gen.py \
      --prompt "Same stickman looking surprised at a glowing receipt tower" \
      --ref art_raw/char_base.png --aspect 16:9 --out art_raw/scene_02.png
"""
from __future__ import annotations

import argparse
import base64
import json
import mimetypes
import sys
import urllib.error
import urllib.request
import uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from _paths import load_env_value

DEFAULT_MODEL = "@cf/black-forest-labs/flux-2-klein-4b"
ASPECT_DIMS = {
    "16:9": (1280, 720),
    "9:16": (720, 1280),
    "1:1": (1024, 1024),
    "4:3": (1024, 768),
}


def _build_multipart(fields: list[tuple[str, str]], files: list[tuple[str, Path]]) -> tuple[bytes, str]:
    boundary = f"----HubzBoundary{uuid.uuid4().hex}"
    chunks: list[bytes] = []

    for name, value in fields:
        chunks.append(f"--{boundary}\r\n".encode("utf-8"))
        chunks.append(f'Content-Disposition: form-data; name="{name}"\r\n\r\n'.encode("utf-8"))
        chunks.append(str(value).encode("utf-8"))
        chunks.append(b"\r\n")

    for field_name, file_path in files:
        ctype = mimetypes.guess_type(file_path.name)[0] or "application/octet-stream"
        chunks.append(f"--{boundary}\r\n".encode("utf-8"))
        chunks.append(
            f'Content-Disposition: form-data; name="{field_name}"; filename="{file_path.name}"\r\n'.encode("utf-8")
        )
        chunks.append(f"Content-Type: {ctype}\r\n\r\n".encode("utf-8"))
        chunks.append(file_path.read_bytes())
        chunks.append(b"\r\n")

    chunks.append(f"--{boundary}--\r\n".encode("utf-8"))
    return b"".join(chunks), f"multipart/form-data; boundary={boundary}"


def _extract_image_bytes(raw: bytes, content_type: str) -> bytes:
    if content_type.startswith("image/"):
        return raw
    payload = json.loads(raw.decode("utf-8"))
    if not payload.get("success", True):
        raise RuntimeError(f"Cloudflare Workers AI error: {payload.get('errors')}")
    result = payload.get("result") or {}
    b64 = result.get("image")
    if not b64:
        raise RuntimeError(f"Unexpected Cloudflare response without result.image: {list(payload.keys())}")
    return base64.b64decode(b64)


def _maybe_reencode(img_bytes: bytes, out_path: Path) -> bytes:
    """Convert Cloudflare JPEG output to true PNG when `--out` ends with .png."""
    if out_path.suffix.lower() == ".png" and not img_bytes.startswith(b"\x89PNG"):
        try:
            import io
            from PIL import Image

            buf = io.BytesIO()
            Image.open(io.BytesIO(img_bytes)).save(buf, format="PNG")
            return buf.getvalue()
        except ImportError:
            pass
    return img_bytes


def parse_args(argv=None):
    parser = argparse.ArgumentParser(
        description="Generate/edit images with Cloudflare Workers AI FLUX.2 [klein] 4B (Apache-2.0)"
    )
    parser.add_argument("--prompt", "-p", required=True, help="Image generation or editing prompt")
    parser.add_argument("--out", "-o", required=True, help="Output image path (.png/.jpg)")
    parser.add_argument("--aspect", choices=sorted(ASPECT_DIMS), default="16:9", help="Preset aspect ratio (default: 16:9)")
    parser.add_argument("--width", type=int, help="Explicit width override (multiple of 64)")
    parser.add_argument("--height", type=int, help="Explicit height override (multiple of 64)")
    parser.add_argument("--seed", type=int, help="Optional integer seed")
    parser.add_argument("--ref", action="append", default=[], help="Reference image path (repeat up to 4 times)")
    parser.add_argument("--model", default=DEFAULT_MODEL, help=f"Workers AI model ID (default: {DEFAULT_MODEL})")
    parser.add_argument("--timeout", type=int, default=120, help="HTTP timeout in seconds (default: 120)")
    parser.add_argument("--dry-run", action="store_true", help="Print planned request metadata without calling API")
    return parser.parse_args(argv)


def main(argv=None) -> int:
    args = parse_args(argv)
    if len(args.ref) > 4:
        print("ERROR: Cloudflare FLUX.2-klein supports at most 4 --ref images.", file=sys.stderr)
        return 2

    refs: list[tuple[str, Path]] = []
    for idx, ref_str in enumerate(args.ref):
        p = Path(ref_str)
        if not p.is_file():
            print(f"ERROR: Reference image not found: {p}", file=sys.stderr)
            return 2
        refs.append((f"input_image_{idx}", p))

    w, h = ASPECT_DIMS[args.aspect]
    width = args.width or w
    height = args.height or h

    fields: list[tuple[str, str]] = [
        ("prompt", args.prompt),
        ("width", str(width)),
        ("height", str(height)),
    ]
    if args.seed is not None:
        fields.append(("seed", str(args.seed)))

    if args.dry_run:
        print(json.dumps({
            "dry_run": True,
            "model": args.model,
            "width": width,
            "height": height,
            "seed": args.seed,
            "refs": [str(p) for _, p in refs],
            "out": args.out,
        }, indent=2))
        return 0

    account_id = load_env_value("CLOUDFLARE_ACCOUNT_ID")
    api_token = load_env_value("CLOUDFLARE_API_TOKEN")
    if not account_id or not api_token:
        print(
            "ERROR: Missing CLOUDFLARE_ACCOUNT_ID or CLOUDFLARE_API_TOKEN in workspace .env.\n"
            "Save them safely with:\n"
            "  python .agents/skills/hubz-story-skill/scripts/doctor.py --store-key CLOUDFLARE_ACCOUNT_ID\n"
            "  python .agents/skills/hubz-story-skill/scripts/doctor.py --store-key CLOUDFLARE_API_TOKEN",
            file=sys.stderr,
        )
        return 2

    url = f"https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/run/{args.model}"
    body, content_type = _build_multipart(fields, refs)
    req = urllib.request.Request(
        url,
        data=body,
        method="POST",
        headers={
            "Authorization": f"Bearer {api_token}",
            "Content-Type": content_type,
            "User-Agent": "hubz-story-skill/1.4",
        },
    )

    try:
        with urllib.request.urlopen(req, timeout=args.timeout) as resp:
            resp_ct = resp.headers.get("Content-Type", "")
            img_bytes = _extract_image_bytes(resp.read(), resp_ct)
    except urllib.error.HTTPError as exc:
        err_body = exc.read().decode("utf-8", errors="replace")[:500]
        print(f"ERROR: HTTP {exc.code} from Cloudflare Workers AI: {err_body}", file=sys.stderr)
        return 1
    except Exception as exc:
        print(f"ERROR: Cloudflare FLUX.2 request failed: {exc}", file=sys.stderr)
        return 1

    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    img_bytes = _maybe_reencode(img_bytes, out_path)
    out_path.write_bytes(img_bytes)
    print(f"Saved {out_path} ({len(img_bytes):,} bytes, {width}x{height}, {args.model})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
