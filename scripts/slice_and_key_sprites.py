#!/usr/bin/env python3
"""
Reusable B6+ v4 Sprite Chroma-Keyer, 2D Connected-Component + Multi-Source BFS Sheet Slicer,
and Head/Sandal Baseline Auto-Aligner.

Usage:
  python slice_and_key_sprites.py --config projects/ep11-.../art_raw/slice_config.json

Config JSON schema:
{
  "raw_dir": ".../art_raw",
  "out_dir": ".../remotion/public/art",
  "dim_json": ".../remotion/src/sprite_dims.json",
  "inspect_dir": ".../scratch",
  "prefix": "ep11",
  "backdrops": ["bg_ep11_..."],
  "green_singles": [],
  "magenta_sprites": ["fg_...", "prop_..."],
  "gold_despill": ["prop_..."],
  "strong_gold_despill": ["prop_glowing_..."],
  "cycles": [
    {"prefix": "hero_walk", "sheets": ["sheet_hero_walk_A", "sheet_hero_walk_B"], "interleave": true},
    {"prefix": "king_act", "sheets": ["sheet_king_act"], "interleave": false}
  ]
}
"""

import argparse
from collections import deque
import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter


def find_raw(raw_dir: Path, name: str) -> Path:
    for ext in (".jpg", ".png", ".jpeg", ".webp"):
        p = raw_dir / f"{name}{ext}"
        if p.exists():
            return p
    raise FileNotFoundError(f"Raw asset not found: {name} in {raw_dir}")


def key_green(arr: np.ndarray) -> np.ndarray:
    r = arr[:, :, 0].astype(np.float32)
    g = arr[:, :, 1].astype(np.float32)
    b = arr[:, :, 2].astype(np.float32)
    max_rb = np.maximum(r, b)
    green_excess = g - max_rb
    alpha = np.where(green_excess > 48, 0.0, np.where(green_excess > 18, (48.0 - green_excess) / 30.0 * 255.0, 255.0))
    spill = np.maximum(0.0, g - max_rb)
    g_clean = np.where(alpha > 0, np.minimum(g, max_rb + spill * 0.22), g)
    return np.clip(np.stack([r, g_clean, b, alpha], axis=-1), 0, 255).astype(np.uint8)


def key_magenta(arr: np.ndarray, gold_despill: bool = False, strong_gold: bool = False) -> np.ndarray:
    r = arr[:, :, 0].astype(np.float32)
    g = arr[:, :, 1].astype(np.float32)
    b = arr[:, :, 2].astype(np.float32)
    min_rb = np.minimum(r, b)
    mag_excess = min_rb - g
    alpha = np.where(mag_excess > 48, 0.0, np.where(mag_excess > 16, (48.0 - mag_excess) / 32.0 * 255.0, 255.0))

    if gold_despill:
        pink_mask = (alpha > 0) & (mag_excess > 4)
        b_clean = np.where(pink_mask, np.minimum(b, g * 0.85), b)
        g_clean = np.where(pink_mask, np.minimum(255.0, g + mag_excess * 0.48), g)
        if strong_gold:
            salmon = (alpha > 0) & (r > g_clean + 14) & (b_clean > 85)
            g_clean = np.where(salmon, np.minimum(255.0, g_clean + (r - g_clean) * 0.65), g_clean)
            b_clean = np.where(salmon, np.minimum(b_clean, g_clean * 0.68), b_clean)
    else:
        pink_mask = (alpha > 0) & (mag_excess > 4)
        b_clean = np.where(pink_mask, np.minimum(b, g + (b - g) * 0.25), b)
        g_clean = g
    return np.clip(np.stack([r, g_clean, b_clean, alpha], axis=-1), 0, 255).astype(np.uint8)


def trim_and_save(rgba: np.ndarray, out_path: Path, max_dim: int = 1024) -> float:
    ys, xs = np.where(rgba[:, :, 3] > 24)
    if len(xs) == 0:
        raise RuntimeError(f"Empty alpha for {out_path.name}")
    pad = 8
    x0, x1 = max(0, int(xs.min()) - pad), min(rgba.shape[1], int(xs.max()) + pad + 1)
    y0, y1 = max(0, int(ys.min()) - pad), min(rgba.shape[0], int(ys.max()) + pad + 1)
    crop = Image.fromarray(rgba[y0:y1, x0:x1])
    if max(crop.size) > max_dim:
        crop.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
    crop.save(out_path, optimize=True)
    return round(crop.size[0] / crop.size[1], 4)


def label_2d_components(mask_small: np.ndarray):
    H, W = mask_small.shape
    labels = np.zeros((H, W), dtype=np.int32)
    cur = 0
    comps = []
    for y in range(H):
        for x in range(W):
            if mask_small[y, x] and labels[y, x] == 0:
                cur += 1
                q = deque([(y, x)])
                labels[y, x] = cur
                cnt = 0
                sum_x = 0
                while q:
                    cy, cx = q.popleft()
                    cnt += 1
                    sum_x += cx
                    for ny in (cy - 1, cy, cy + 1):
                        if 0 <= ny < H:
                            for nx in (cx - 1, cx, cx + 1):
                                if 0 <= nx < W and mask_small[ny, nx] and labels[ny, nx] == 0:
                                    labels[ny, nx] = cur
                                    q.append((ny, nx))
                comps.append((cur, cnt, sum_x / cnt))
    return labels, comps


def extract_4_poses(raw_dir: Path, name: str, key_mode: str = "green", gold_despill: bool = False, quad_grid: bool = False):
    """
    Separate 4 poses/frames on a horizontal 16:9 chroma sheet using 2D connected components
    plus Multi-Source BFS inside the un-eroded alpha mask so thin stickman legs, gloves,
    overlapping props, or delicate flame/sparkle tips remain 100% attached to their slot.
    Set quad_grid=True for disconnected particle/sparkle FX sheets arranged in 4 equal columns.
    """
    raw_rgb = np.array(Image.open(find_raw(raw_dir, name)).convert("RGB"))
    if key_mode == "magenta":
        rgba = key_magenta(raw_rgb, gold_despill=gold_despill, strong_gold=gold_despill)
    else:
        rgba = key_green(raw_rgb)
    H, W = rgba.shape[:2]
    if quad_grid:
        cw = W // 4
        poses = []
        for i in range(4):
            sub = rgba[:, i * cw : (i + 1) * cw].copy()
            poses.append(sub)
        print(f"  [QUAD] {name}: 4 equal cells ({cw}x{H})")
        return poses
    scale = 2
    sw, sh = W // scale, H // scale
    alpha_im = Image.fromarray((rgba[:, :, 3] > 24).astype(np.uint8) * 255).resize((sw, sh), Image.Resampling.NEAREST)

    big = []
    labels = None
    for erode_sz in (0, 3, 5, 7):
        test_im = alpha_im.filter(ImageFilter.MinFilter(erode_sz)) if erode_sz > 0 else alpha_im
        small = np.array(test_im) > 127
        labels, comps = label_2d_components(small)
        comps.sort(key=lambda c: c[1], reverse=True)
        big = [c for c in comps if comps and c[1] >= comps[0][1] * 0.15]
        if len(big) == 4:
            print(f"  [2D-CC] {name}: 4 components (erode={erode_sz})")
            break

    if len(big) == 4:
        big.sort(key=lambda c: c[2])
        owner = np.zeros((sh, sw), dtype=np.int8)
        full_small = np.array(alpha_im) > 127
        q = deque()
        for slot, (cid, _, _) in enumerate(big, start=1):
            ys_c, xs_c = np.where(labels == cid)
            owner[ys_c, xs_c] = slot
            for y0, x0 in zip(ys_c.tolist(), xs_c.tolist()):
                q.append((y0, x0, slot))
        while q:
            cy, cx, sl = q.popleft()
            for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                if 0 <= ny < sh and 0 <= nx < sw and full_small[ny, nx] and owner[ny, nx] == 0:
                    owner[ny, nx] = sl
                    q.append((ny, nx, sl))
        owner_full = np.array(Image.fromarray(owner.astype(np.uint8)).resize((W, H), Image.Resampling.NEAREST))
        poses = []
        for slot in (1, 2, 3, 4):
            sub = rgba.copy()
            sub[owner_full != slot, 3] = 0
            ys, xs = np.where(sub[:, :, 3] > 24)
            poses.append(sub[int(ys.min()):int(ys.max()) + 1, int(xs.min()):int(xs.max()) + 1])
        return poses

    # Valley-split fallback if two figures overlapped too heavily for erosion
    print(f"  [FALLBACK] {name}: found {len(big)} components, using minimum-ink valley split")
    col_counts = (rgba[:, :, 3] > 24).sum(axis=0)
    col_fg = col_counts > 10
    spans, in_s, s0 = [], False, 0
    for x, flag in enumerate(col_fg):
        if flag and not in_s:
            in_s, s0 = True, x
        elif not flag and in_s:
            in_s = False
            if x - s0 >= 35:
                spans.append((s0, x))
    if in_s and len(col_fg) - s0 >= 35:
        spans.append((s0, len(col_fg)))
    while len(spans) < 4:
        widest_i = max(range(len(spans)), key=lambda i: spans[i][1] - spans[i][0])
        a, b = spans[widest_i]
        margin = max(40, int((b - a) * 0.25))
        valley_rel = int(np.argmin(col_counts[a + margin : b - margin]))
        split_x = a + margin + valley_rel
        spans = spans[:widest_i] + [(a, split_x), (split_x, b)] + spans[widest_i + 1:]
    poses = []
    for x0, x1 in spans[:4]:
        sub = rgba[:, x0:x1].copy()
        ys, xs = np.where(sub[:, :, 3] > 24)
        poses.append(sub[int(ys.min()):int(ys.max()) + 1, int(xs.min()):int(xs.max()) + 1])
    return poses


def align_and_save_cycle(poses, out_dir: Path, prefix: str, target_h: int = 676):
    norm = []
    for pose in poses:
        h, w = pose.shape[:2]
        if abs(h - target_h) > 2:
            nw = max(1, int(round(w * (target_h / h))))
            pose = np.array(Image.fromarray(pose).resize((nw, target_h), Image.Resampling.LANCZOS))
            h, w = pose.shape[:2]
        band = pose[int(h * 0.10):int(h * 0.42), :, 3] > 24
        _, b_xs = np.where(band)
        torso_cx = float(np.median(b_xs)) if len(b_xs) else w / 2.0
        norm.append((pose, w, h, torso_cx))

    pad = 16
    half_w = max(max(int(p[3]) for p in norm), max(int(p[1] - p[3]) for p in norm)) + pad
    can_w = half_w * 2
    can_h = target_h + pad * 2
    aspect = round(can_w / can_h, 4)

    frames_im = []
    for idx, (pose, w, h, torso_cx) in enumerate(norm):
        canvas = np.zeros((can_h, can_w, 4), dtype=np.uint8)
        ox = max(0, min(can_w - w, int(round(half_w - torso_cx))))
        oy = (can_h - pad) - h
        canvas[oy:oy + h, ox:ox + w] = pose
        im = Image.fromarray(canvas)
        im.save(out_dir / f"{prefix}_{idx}.png", optimize=True)
        frames_im.append(im)

    print(f"[CYCLE] {prefix}_0..{len(norm)-1}.png -> {can_w}x{can_h} aspect={aspect}")
    return aspect, frames_im, can_w, can_h, pad


def make_checker(w: int, h: int, cell: int = 16) -> Image.Image:
    ys, xs = np.indices((h, w))
    pat = ((xs // cell) + (ys // cell)) % 2
    img = np.where(pat[:, :, None] == 0, [42, 46, 54], [62, 68, 78]).astype(np.uint8)
    return Image.fromarray(img)


def main():
    ap = argparse.ArgumentParser(description="B6+ v4 sprite keyer & 2D-CC multi-source BFS sheet slicer")
    ap.add_argument("--config", required=True, help="Path to slice_config.json")
    args = ap.parse_args()

    cfg = json.loads(Path(args.config).read_text(encoding="utf-8"))
    raw_dir = Path(cfg["raw_dir"])
    out_dir = Path(cfg["out_dir"])
    dim_json = Path(cfg["dim_json"])
    inspect_dir = Path(cfg["inspect_dir"])
    ep_prefix = cfg.get("prefix", "ep")
    out_dir.mkdir(parents=True, exist_ok=True)
    inspect_dir.mkdir(parents=True, exist_ok=True)

    dims = {}

    for name in cfg.get("backdrops", []):
        im = Image.open(find_raw(raw_dir, name)).convert("RGB")
        if im.size != (1920, 1080):
            im = im.resize((1920, 1080), Image.Resampling.LANCZOS)
        im.save(out_dir / f"{name}.png", optimize=True)
        dims[name] = round(1920 / 1080, 4)
        print(f"[BG] {name}.png -> 1920x1080")

    prop_list = []
    for name in cfg.get("green_singles", []):
        rgba = key_green(np.array(Image.open(find_raw(raw_dir, name)).convert("RGB")))
        dst = out_dir / f"{name}.png"
        dims[name] = trim_and_save(rgba, dst)
        prop_list.append((name, dst))
        print(f"[KEY-G] {name}.png -> aspect={dims[name]}")

    gold_set = set(cfg.get("gold_despill", []))
    strong_set = set(cfg.get("strong_gold_despill", []))
    for name in cfg.get("magenta_sprites", []):
        arr = np.array(Image.open(find_raw(raw_dir, name)).convert("RGB"))
        rgba = key_magenta(arr, gold_despill=(name in gold_set), strong_gold=(name in strong_set))
        dst = out_dir / f"{name}.png"
        dims[name] = trim_and_save(rgba, dst)
        prop_list.append((name, dst))
        print(f"[KEY-M] {name}.png -> aspect={dims[name]}")

    strip_rows = []
    for cyc in cfg.get("cycles", []):
        sheets = cyc["sheets"]
        key_mode = cyc.get("key", "green")
        g_despill = bool(cyc.get("gold_despill", False))
        q_grid = bool(cyc.get("quad_grid", False))
        if cyc.get("interleave") and len(sheets) == 2:
            a = extract_4_poses(raw_dir, sheets[0], key_mode=key_mode, gold_despill=g_despill, quad_grid=q_grid)
            b = extract_4_poses(raw_dir, sheets[1], key_mode=key_mode, gold_despill=g_despill, quad_grid=q_grid)
            poses = [a[0], b[0], a[1], b[1], a[2], b[2], a[3], b[3]]
        else:
            poses = []
            for sname in sheets:
                poses.extend(extract_4_poses(raw_dir, sname, key_mode=key_mode, gold_despill=g_despill, quad_grid=q_grid))

        aspect, frames_im, cw, ch, pad = align_and_save_cycle(poses, out_dir, cyc["prefix"])
        dims[cyc["prefix"]] = aspect

        thumb_h = 260
        thumb_w = int(cw * (thumb_h / ch))
        row_im = Image.new("RGB", (thumb_w * len(frames_im), thumb_h + 28), (38, 44, 54))
        d = ImageDraw.Draw(row_im)
        for i, fim in enumerate(frames_im):
            t_im = fim.resize((thumb_w, thumb_h), Image.Resampling.LANCZOS)
            row_im.paste(t_im, (i * thumb_w, 0), t_im)
            d.line([(i * thumb_w, thumb_h - int(pad * thumb_h / ch)), ((i + 1) * thumb_w, thumb_h - int(pad * thumb_h / ch))], fill=(80, 220, 120), width=1)
            d.line([(i * thumb_w + thumb_w // 2, 0), (i * thumb_w + thumb_w // 2, thumb_h)], fill=(255, 100, 100), width=1)
        d.rectangle([0, thumb_h, row_im.size[0], thumb_h + 28], fill=(16, 20, 28))
        d.text((10, thumb_h + 6), f"{cyc['prefix']} ({len(frames_im)}f, aspect={aspect})", fill=(255, 224, 120))
        strip_rows.append(row_im)

    dim_json.parent.mkdir(parents=True, exist_ok=True)
    dim_json.write_text(json.dumps(dims, indent=2), encoding="utf-8")
    print(f"[DIMS] Saved {len(dims)} entries to {dim_json}")

    if prop_list:
        cols = 4
        rows = (len(prop_list) + cols - 1) // cols
        tile = 340
        psheet = make_checker(cols * tile, rows * tile)
        pdraw = ImageDraw.Draw(psheet)
        for idx, (name, path) in enumerate(prop_list):
            r, c = divmod(idx, cols)
            im = Image.open(path).convert("RGBA")
            im.thumbnail((tile - 24, tile - 44), Image.Resampling.LANCZOS)
            ox = c * tile + (tile - im.size[0]) // 2
            oy = r * tile + (tile - 30 - im.size[1]) // 2
            psheet.paste(im, (ox, oy), im)
            pdraw.rectangle([c * tile, (r + 1) * tile - 28, (c + 1) * tile, (r + 1) * tile], fill=(18, 22, 28))
            pdraw.text((c * tile + 8, (r + 1) * tile - 22), name, fill=(255, 220, 120))
        psheet.save(inspect_dir / f"{ep_prefix}_props_sheet.png")

    if strip_rows:
        max_rw = max(r.size[0] for r in strip_rows)
        total_rh = sum(r.size[1] for r in strip_rows)
        asheet = Image.new("RGB", (max_rw, total_rh), (24, 28, 36))
        y_cur = 0
        for r in strip_rows:
            asheet.paste(r, (0, y_cur))
            y_cur += r.size[1]
        asheet.save(inspect_dir / f"{ep_prefix}_anim_sheets.png")
    print(f"[SHEETS] Inspection sheets written to {inspect_dir}")


if __name__ == "__main__":
    main()
