#!/usr/bin/env python3
"""1-command pre-render batch still calibration & VO-labeled contact sheet (QA Check 2).

Reads `remotion/src/beats.json`, renders the exact midpoint frame for 100% of VO lines
(or a subset via `--lines`) via `remotion still`, appends VO line labels via
`contact_sheet.annotate_vo_tile`, and tiles paginated calibration sheets BEFORE full MP4 render.

Usage:
  python scripts/calibrate_stills.py --ep-dir projects/season-2/s2-10-hujan-meteor-geminid --keep-stills
  python scripts/calibrate_stills.py --ep-dir projects/season-2/s2-10-hujan-meteor-geminid --dry-run
"""
from __future__ import annotations

import argparse
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from contact_sheet import _format_ts, annotate_vo_tile, tile
from win_encoding import ensure_utf8_output


def detect_composition(root_tsx: Path) -> tuple[str | None, str | None]:
    """Extract main Remotion Composition id from Root.tsx, skipping *Thumb* compositions if ambiguous."""
    if not root_tsx.is_file():
        return None, f"missing {root_tsx}"
    text = root_tsx.read_text(encoding="utf-8", errors="ignore")
    ids = re.findall(r"""<Composition[^>]*\bid=["']([^"']+)["']""", text, flags=re.DOTALL)
    if not ids:
        return None, f"no <Composition id=... /> found in {root_tsx}"
    if len(ids) == 1:
        return ids[0], None
    non_thumb = [cid for cid in ids if "thumb" not in cid.lower()]
    if len(non_thumb) == 1:
        return non_thumb[0], None
    return None, f"multiple compositions found in {root_tsx}: {ids}; pass --comp <id>"


def find_browser_executable(remotion_dir: Path, explicit: Path | None = None) -> Path | None:
    if explicit is not None:
        return explicit if explicit.is_file() else None
    cache_root = remotion_dir / "node_modules" / ".remotion"
    if not cache_root.is_dir():
        return None
    target_names = ("chrome-headless-shell.exe", "chrome-headless-shell")
    for name in target_names:
        matches = sorted(cache_root.rglob(name))
        if matches:
            return matches[0]
    return None


def parse_line_filter(spec: str | None) -> set[int] | None:
    if not spec or not spec.strip():
        return None
    wanted: set[int] = set()
    for part in spec.split(","):
        part = part.strip()
        if not part:
            continue
        if "-" in part:
            lo_s, hi_s = part.split("-", 1)
            lo, hi = int(lo_s.strip()), int(hi_s.strip())
            wanted.update(range(min(lo, hi), max(lo, hi) + 1))
        else:
            wanted.add(int(part))
    return wanted


def plan_outputs(out_path: Path, count: int, per_sheet: int) -> list[Path]:
    pages = max(1, math.ceil(count / max(1, per_sheet)))
    if pages == 1:
        return [out_path]
    return [
        out_path.with_name(f"{out_path.stem}_part{p}{out_path.suffix}")
        for p in range(1, pages + 1)
    ]


def scale_to_tile(src_png: Path, dst_png: Path, width: int) -> None:
    from PIL import Image

    with Image.open(src_png) as im:
        im_rgb = im.convert("RGB")
        new_h = max(2, round(im_rgb.height * width / im_rgb.width) & ~1)
        resized = im_rgb.resize((width, new_h), Image.Resampling.LANCZOS)
        dst_png.parent.mkdir(parents=True, exist_ok=True)
        resized.save(dst_png)


def build_calib_sheets(
    items: list[tuple[Path, str, str]],
    out_path: Path,
    cols: int,
    per_sheet: int,
    width: int,
    work_dir: Path,
) -> list[Path]:
    """Scale raw stills, burn VO headers/footers via annotate_vo_tile, and tile paginated sheets."""
    tiles: list[Path] = []
    for idx, (raw_png, header, vo_text) in enumerate(items, start=1):
        tile_png = work_dir / f"tile_{idx:04d}.png"
        scale_to_tile(raw_png, tile_png, width)
        annotate_vo_tile(tile_png, header, vo_text)
        tiles.append(tile_png)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    outputs = plan_outputs(out_path, len(tiles), per_sheet)
    for page_idx, page_out in enumerate(outputs):
        chunk = tiles[page_idx * per_sheet : (page_idx + 1) * per_sheet]
        tile(chunk, cols, page_out)
    return outputs


def render_still(
    remotion_dir: Path,
    comp_id: str,
    frame_num: int,
    out_png: Path,
    gl: str,
    browser_exe: Path | None,
    props_file: Path | None,
) -> None:
    npx_cmd = "npx.cmd" if os.name == "nt" else "npx"
    cmd = [
        npx_cmd,
        "remotion",
        "still",
        "src/index.ts",
        comp_id,
        str(out_png),
        f"--frame={frame_num}",
        f"--gl={gl}",
    ]
    if browser_exe is not None:
        cmd.append(f"--browser-executable={browser_exe}")
    if props_file is not None:
        cmd.append(f"--props={props_file}")
    out_png.parent.mkdir(parents=True, exist_ok=True)
    proc = subprocess.run(cmd, cwd=str(remotion_dir), capture_output=True, text=True)
    if proc.returncode != 0 or not out_png.is_file():
        err_tail = (proc.stderr or proc.stdout or "").strip()[-800:]
        raise RuntimeError(f"remotion still failed at frame {frame_num} (rc={proc.returncode}): {err_tail}")


def main() -> int:
    ensure_utf8_output()
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--ep-dir", type=Path, required=True, help="Episode directory under projects/")
    ap.add_argument("--beats", type=Path, default=None, help="Override beats.json path")
    ap.add_argument("--comp", type=str, default=None, help="Remotion Composition ID (auto-detected from Root.tsx)")
    ap.add_argument("--fps", type=int, default=30, help="Timeline FPS (default: 30)")
    ap.add_argument("--lines", type=str, default=None, help="1-based line filter CSV/ranges (e.g. '1,4,10-12')")
    ap.add_argument("--out", type=Path, default=None, help="Output contact sheet PNG (default: <ep>/out/calib_sheet.png)")
    ap.add_argument("--per-sheet", type=int, default=12, help="Tiles per paginated sheet (default: 12)")
    ap.add_argument("--cols", type=int, default=4, help="Columns per sheet (default: 4)")
    ap.add_argument("--width", type=int, default=480, help="Tile width in px (default: 480)")
    ap.add_argument("--keep-stills", action="store_true", help="Keep full-size stills in <ep>/out/calib_stills/")
    ap.add_argument("--hide-captions", action="store_true", help="Pass hideCaptions:true via temp JSON --props file")
    ap.add_argument("--browser-executable", type=Path, default=None, help="Path to chrome-headless-shell executable")
    ap.add_argument("--gl", type=str, default="angle", help="Remotion --gl backend (default: angle)")
    ap.add_argument("--dry-run", action="store_true", help="Print plan and frame numbers without rendering")
    args = ap.parse_args()

    ep_dir = args.ep_dir.resolve()
    remotion_dir = ep_dir / "remotion"
    beats_path = (args.beats or (remotion_dir / "src" / "beats.json")).resolve()
    if not beats_path.is_file():
        print(f"CALIB_STILLS_FAIL missing {beats_path}", file=sys.stderr)
        return 1

    beats_data = json.loads(beats_path.read_text(encoding="utf-8"))
    raw_lines = beats_data.get("lines") or []
    if not raw_lines:
        print(f"CALIB_STILLS_FAIL beats.json has no lines: {beats_path}", file=sys.stderr)
        return 1

    comp_id = args.comp
    if not comp_id:
        comp_id, comp_err = detect_composition(remotion_dir / "src" / "Root.tsx")
        if comp_err or not comp_id:
            print(f"CALIB_STILLS_FAIL {comp_err}", file=sys.stderr)
            return 1

    wanted = parse_line_filter(args.lines)
    targets: list[tuple[int, float, int, str]] = []
    for row in raw_lines:
        line_no = int(row["line"])
        if wanted is not None and line_no not in wanted:
            continue
        start = float(row.get("start", 0.0))
        end = float(row.get("end", start))
        mid = (start + end) / 2.0
        frame_num = max(0, round(mid * args.fps))
        text = str(row.get("text", "")).strip()
        targets.append((line_no, mid, frame_num, text))

    if not targets:
        print("CALIB_STILLS_FAIL no matching lines selected", file=sys.stderr)
        return 1

    out_path = (args.out or (ep_dir / "out" / "calib_sheet.png")).resolve()
    browser_exe = find_browser_executable(remotion_dir, args.browser_executable)
    if args.browser_executable is not None and browser_exe is None:
        print(f"CALIB_STILLS_FAIL --browser-executable not found: {args.browser_executable}", file=sys.stderr)
        return 1

    planned_sheets = plan_outputs(out_path, len(targets), args.per_sheet)

    if args.dry_run:
        print(f"comp={comp_id} fps={args.fps} lines={len(targets)} gl={args.gl} browser={browser_exe or 'auto'}")
        for line_no, mid, frame_num, text in targets:
            print(f"  L{line_no:02d} t={_format_ts(mid)} f={frame_num:04d} | {text[:72]}")
        print("outputs=" + ",".join(str(p) for p in planned_sheets))
        print(f"CALIB_STILLS_DRY_RUN comp={comp_id} lines={len(targets)} pages={len(planned_sheets)}")
        return 0

    stills_dir = (ep_dir / "out" / "calib_stills") if args.keep_stills else None
    if stills_dir is not None:
        stills_dir.mkdir(parents=True, exist_ok=True)

    props_tmp: Path | None = None
    with tempfile.TemporaryDirectory(prefix="hubz_calib_") as tmp:
        tmp_dir = Path(tmp)
        try:
            if args.hide_captions:
                props_tmp = tmp_dir / "props_hide.json"
                props_tmp.write_text('{"hideCaptions":true}\n', encoding="ascii")

            rendered: list[tuple[Path, str, str]] = []
            for idx, (line_no, mid, frame_num, text) in enumerate(targets, start=1):
                raw_png = (
                    (stills_dir / f"L{line_no:02d}_f{frame_num:04d}.png")
                    if stills_dir is not None
                    else (tmp_dir / f"raw_{idx:04d}.png")
                )
                print(f"[Calib {idx}/{len(targets)}] L{line_no:02d} f={frame_num} ({_format_ts(mid)})...", flush=True)
                render_still(remotion_dir, comp_id, frame_num, raw_png, args.gl, browser_exe, props_tmp)
                rendered.append((raw_png, f"L{line_no:02d} | {_format_ts(mid)} (f{frame_num})", text))

            outputs = build_calib_sheets(rendered, out_path, args.cols, args.per_sheet, args.width, tmp_dir)
        finally:
            if props_tmp is not None and props_tmp.exists():
                props_tmp.unlink(missing_ok=True)

    print(
        f"CALIB_STILLS_PASS comp={comp_id} lines={len(targets)} pages={len(outputs)} "
        f"outputs={','.join(str(p) for p in outputs)}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
