#!/usr/bin/env python3
"""Contact sheet of a rendered video: one settled frame per scene, tiled into one PNG.

The design critique in the video-design skill looks at a video the way a juror looks at a page: every
scene at once, at rest. This finds the scene cuts (ffmpeg scene detection), takes the frame a moment
before each cut (after the scene's entrances have played, before the next scene starts), and tiles
them in order. Works on any MP4, whatever built it.

    uv run tools/contact_sheet.py out/video.mp4                      # -> out/video.sheet.png
    uv run tools/contact_sheet.py out/video.mp4 --at 4.2,13.8,31     # frames at chosen seconds
    uv run tools/contact_sheet.py out/video.mp4 --count 12           # evenly spaced, no detection
    uv run tools/contact_sheet.py out/video.mp4 --vo-audit --beats remotion/src/beats.json -o out/vo_audit.png
    uv run tools/contact_sheet.py out/video.mp4 --keep-frames        # also keep each frame as a PNG

Detection compares colour, not just brightness, so a cut between two fields of the same lightness is
found; a slow cross-fade or a camera move may not be: lower --threshold, or pass --at.
"""
from __future__ import annotations

import argparse
import json
import math
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path


# The container's duration can run past the last video frame (audio is longer), so a frame is never asked for
# closer to the end than this; a seek beyond the last frame writes no image.
END_MARGIN = 0.5

# Platform UI safe-zone insets as (top, right, bottom, left) fractions of frame size (adapted from givemotion).
SAFE_ZONES: dict[str, tuple[float, float, float, float]] = {
    "shorts": (220 / 1920, 60 / 1080, 380 / 1920, 60 / 1080),
    "reels": (220 / 1920, 60 / 1080, 380 / 1920, 60 / 1080),
    "tiktok": (220 / 1920, 120 / 1080, 380 / 1920, 60 / 1080),
    "16x9": (0.05, 0.05, 0.05, 0.05),
}


def grid_filters(preset: str) -> str:
    """FFmpeg drawbox overlays for rule-of-thirds + platform safe-zone borders."""
    top, right, bottom, left = SAFE_ZONES[preset]
    boxes = [
        "drawbox=x=iw/3:y=0:w=1:h=ih:color=white@0.28:t=fill",
        "drawbox=x=2*iw/3:y=0:w=1:h=ih:color=white@0.28:t=fill",
        "drawbox=x=0:y=ih/3:w=iw:h=1:color=white@0.28:t=fill",
        "drawbox=x=0:y=2*ih/3:w=iw:h=1:color=white@0.28:t=fill",
        f"drawbox=x=iw*{left:.4f}:y=ih*{top:.4f}:w=iw*{1-left-right:.4f}:h=ih*{1-top-bottom:.4f}:color=cyan@0.85:t=2",
    ]
    if preset in ("shorts", "reels", "tiktok"):
        boxes.append(f"drawbox=x=0:y=ih*{1-bottom:.4f}:w=iw:h=ih*{bottom:.4f}:color=red@0.14:t=fill")
        boxes.append(f"drawbox=x=iw*{1-right:.4f}:y=ih*{top:.4f}:w=iw*{right:.4f}:h=ih*{1-top-bottom:.4f}:color=red@0.18:t=fill")
    elif preset == "16x9":
        boxes.append("drawbox=x=iw*0.80:y=ih*0.82:w=iw*0.20:h=ih*0.18:color=red@0.25:t=fill")
    return ",".join(boxes)


def ffprobe_duration(path: Path) -> float:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
        capture_output=True, text=True, check=True,
    ).stdout.strip()
    return float(out)


def scene_cuts(path: Path, threshold: float, fps: int = 8) -> list[float]:
    """Timestamps (s) of scene boundaries: hard changes in the picture, colour included, and blanks.

    ffmpeg's own scene score is mostly brightness, so a cut between two fields of the same lightness
    (orange to sky blue) scores near zero. Instead compare tiny RGB thumbnails `fps` times a second: the
    mean absolute difference per channel, 0-1, above `threshold` is a cut. Scenes that share one ground
    often fade their content out and the next one in, with no hard change at all; a run of near-uniform
    frames (the bare ground) between two busier ones counts as a boundary too.
    """
    w, h = 32, 18
    proc = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(path), "-an", "-vf", f"fps={fps},scale={w}:{h}",
         "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
        capture_output=True, check=True,
    )
    size = w * h * 3
    data = proc.stdout
    frames = [data[i:i + size] for i in range(0, len(data) - size + 1, size)]

    def spread(f: bytes) -> float:
        # mean distance of each pixel from the frame's mean colour, 0-1: near 0 on a bare field
        n = len(f) // 3
        mean = [sum(f[c::3]) / n for c in range(3)]
        return sum(abs(f[i] - mean[i % 3]) for i in range(len(f))) / (len(f) * 255)

    cuts = []
    for i in range(1, len(frames)):
        a, b = frames[i - 1], frames[i]
        diff = sum(abs(x - y) for x, y in zip(a, b)) / (size * 255)
        if diff > threshold:
            cuts.append(round(i / fps, 3))
    blank = [spread(f) < 0.01 for f in frames]
    i = 0
    while i < len(blank):
        if blank[i]:
            j = i
            while j + 1 < len(blank) and blank[j + 1]:
                j += 1
            if i > 0 and j < len(blank) - 1:  # a blank between content, not the very start or end
                # the scene ends where the blank starts; its fade-out runs into it, so step back past that
                cuts.append(round(i / fps, 3))
            i = j + 1
        else:
            i += 1
    return sorted(cuts)


def settled_times(cuts: list[float], duration: float, before: float, min_scene: float) -> list[float]:
    """One time per scene, `before` seconds ahead of the scene's end (its cut, or the video's end)."""
    bounds = [0.0] + [c for c in cuts if c > min_scene] + [duration]
    # merge cuts closer than min_scene (a flash, a fast transition) into one boundary
    merged = [bounds[0]]
    for b in bounds[1:]:
        if b - merged[-1] >= min_scene:
            merged.append(b)
        else:
            merged[-1] = b
    times = []
    for start, end in zip(merged, merged[1:]):
        t = max(start + (end - start) / 2, end - before)
        times.append(round(min(t, duration - END_MARGIN), 3))
    return times


def grab(path: Path, t: float, out: Path, width: int, grid: str | None = None) -> None:
    vf = f"scale={width}:-2"
    if grid:
        vf = f"{vf},{grid_filters(grid)}"
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-ss", f"{t:.3f}", "-i", str(path), "-frames:v", "1",
         "-vf", vf, str(out)],
        check=True,
    )


def tile(frames: list[Path], cols: int, out: Path) -> None:
    n = len(frames)
    rows = math.ceil(n / cols)
    # pad the grid with black so xstack always gets a full rectangle
    inputs: list[str] = []
    for f in frames:
        inputs += ["-i", str(f)]
    pad = rows * cols - n
    layout = []
    for i in range(rows * cols):
        r, c = divmod(i, cols)
        x = "+".join(["w0"] * c) or "0"
        y = "+".join(["h0"] * r) or "0"
        layout.append(f"{x}_{y}")
    chain = "".join(f"[{i}:v]" for i in range(n))
    if pad:
        chain = f"{chain}" + "".join(f"[b{i}]" for i in range(pad))
        pads = ";".join(f"[0:v]drawbox=c=black:t=fill[b{i}]" for i in range(pad))
        filt = f"{pads};{chain}xstack=inputs={rows * cols}:layout={'|'.join(layout)}"
    else:
        filt = f"{chain}xstack=inputs={n}:layout={'|'.join(layout)}" if n > 1 else "[0:v]null"
    subprocess.run(["ffmpeg", "-v", "error", "-y", *inputs, "-filter_complex", filt, str(out)], check=True)


def _format_ts(sec: float) -> str:
    return f"{int(sec // 60)}:{sec % 60:04.1f}"


def _load_font(candidates: list[str], size: int):
    from PIL import ImageFont
    for cand in candidates:
        try:
            return ImageFont.truetype(cand, size)
        except OSError:
            continue
    return ImageFont.load_default()


def annotate_vo_tile(img_path: Path, header: str, vo_text: str) -> None:
    """Append a uniform dark footer with gold timestamp/line ID and wrapped VO text."""
    try:
        from PIL import Image, ImageDraw
    except ImportError as exc:
        raise RuntimeError("--vo-audit requires Pillow (pip install pillow)") from exc

    im = Image.open(img_path).convert("RGB")
    w, h = im.size
    footer_h = max(124, round(w * 0.28))
    canvas = Image.new("RGB", (w, h + footer_h), (17, 20, 28))
    canvas.paste(im, (0, 0))
    draw = ImageDraw.Draw(canvas)
    draw.rectangle([0, h, w, h + 2], fill=(255, 215, 0))

    bold_font = _load_font(["C:/Windows/Fonts/arialbd.ttf", "arialbd.ttf", "DejaVuSans-Bold.ttf"], max(15, round(w * 0.036)))
    body_font = _load_font(["C:/Windows/Fonts/arial.ttf", "arial.ttf", "DejaVuSans.ttf"], max(13, round(w * 0.031)))

    pad_x = 10
    max_w = w - pad_x * 2
    y = h + 7
    draw.text((pad_x, y), header, font=bold_font, fill=(255, 215, 0))
    hb = draw.textbbox((pad_x, y), header, font=bold_font)
    y = hb[3] + 6

    words = vo_text.split()
    lines: list[str] = []
    cur = ""
    for word in words:
        trial = f"{cur} {word}".strip()
        if draw.textlength(trial, font=body_font) <= max_w or not cur:
            cur = trial
        else:
            lines.append(cur)
            cur = word
    if cur:
        lines.append(cur)

    max_lines = 4
    if len(lines) > max_lines:
        lines = lines[:max_lines]
        while lines[-1] and draw.textlength(lines[-1] + "...", font=body_font) > max_w:
            lines[-1] = lines[-1][:-1].rstrip()
        lines[-1] = lines[-1] + "..."

    line_step = max(16, round(w * 0.039))
    for line in lines:
        if y + line_step <= h + footer_h - 4:
            draw.text((pad_x, y), line, font=body_font, fill=(255, 255, 255))
            y += line_step
    canvas.save(img_path)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("video", type=Path)
    ap.add_argument("-o", "--output", type=Path, help="sheet PNG (default: <video>.sheet.png)")
    ap.add_argument("--at", action="append", help="seconds instead of scene detection: comma-separated, "
                    "or repeat the flag")
    ap.add_argument("--count", type=int, help="this many evenly spaced frames instead of scene detection")
    ap.add_argument("--threshold", type=float, default=0.12, help="picture change between samples, 0-1 (default 0.12)")
    ap.add_argument("--before", type=float, default=0.8, help="seconds before each cut to sample (default 0.8)")
    ap.add_argument("--min-scene", type=float, default=1.5, help="ignore cuts closer together than this (s)")
    ap.add_argument("--cols", type=int, help="columns (default: 3, or 4 above 12 frames / --vo-audit)")
    ap.add_argument("--width", type=int, default=None, help="width of each tile in px (default 480 for --vo-audit, else 640)")
    ap.add_argument("--keep-frames", action="store_true", help="also keep each frame beside the sheet")
    ap.add_argument("--grid", choices=tuple(SAFE_ZONES.keys()),
                    help="overlay rule-of-thirds and platform safe-zone guides (shorts, reels, tiktok, 16x9)")
    ap.add_argument("--transitions", action="store_true",
                    help="sample 3 tight frames (t-0.12s, t, t+0.12s) around scene cuts to catch ghost overlaps/flashes")
    ap.add_argument("--vo-audit", action="store_true",
                    help="sample midpoint frame of 100% of VO lines in --beats and burn line number + VO text under every tile")
    ap.add_argument("--per-sheet", type=int, default=12,
                    help="max tiles per page PNG in --vo-audit mode (default 12 -> writes _part1.png, _part2.png, ...)")
    ap.add_argument("--beats", type=Path,
                    help="beats.json for --vo-audit line-by-line VO labels or --transitions cut timestamps")
    ap.add_argument("--max-cuts", type=int, default=8,
                    help="max cuts sampled in --transitions mode (default 8 -> 24 frames, 3 cols/cut)")
    ap.add_argument("--json", action="store_true", help="print the times and paths as JSON")
    args = ap.parse_args()

    for tool in ("ffmpeg", "ffprobe"):
        if not shutil.which(tool):
            print(f"{tool} not found on PATH", file=sys.stderr)
            return 1
    if not args.video.exists():
        print(f"{args.video} not found", file=sys.stderr)
        return 1

    duration = ffprobe_duration(args.video)
    tile_width = args.width if args.width is not None else (480 if args.vo_audit else 640)
    vo_records: list[tuple[float, str, str, str]] = []

    if args.vo_audit:
        if not args.beats or not args.beats.is_file():
            print("--vo-audit requires an existing --beats beats.json file", file=sys.stderr)
            return 1
        bdata = json.loads(args.beats.read_text(encoding="utf-8"))
        items = bdata if isinstance(bdata, list) else bdata.get("lines", bdata.get("beats", []))
        if not items:
            print(f"No lines/beats found in {args.beats}", file=sys.stderr)
            return 1
        times = []
        for idx, b in enumerate(items):
            st = float(b.get("startSec", b.get("start", 0.0)))
            en = float(b.get("endSec", b.get("end", st + 1.0)))
            t_mid = round(min(max(0.0, (st + en) * 0.5), duration - END_MARGIN), 3)
            line_id = b.get("line", idx + 1)
            tag = f"L{int(line_id):02d}" if isinstance(line_id, int) or str(line_id).isdigit() else str(line_id)
            header = f"{tag} [{_format_ts(t_mid)}] ({st:.1f}-{en:.1f}s)"
            vo_text = str(b.get("text", b.get("spoken", ""))).strip()
            times.append(t_mid)
            vo_records.append((t_mid, tag, header, vo_text))
        how = f"{len(vo_records)} VO lines (100% line-by-line midpoint audit)"
    elif args.transitions:
        cut_points: list[float] = []
        if args.beats and args.beats.is_file():
            bdata = json.loads(args.beats.read_text(encoding="utf-8"))
            items = bdata if isinstance(bdata, list) else bdata.get("lines", bdata.get("beats", []))
            for b in items:
                st = b.get("startSec", b.get("start"))
                if isinstance(st, (int, float)) and 0.3 < st < duration - END_MARGIN:
                    cut_points.append(float(st))
        else:
            raw_cuts = scene_cuts(args.video, args.threshold)
            for c in raw_cuts:
                if 0.3 < c < duration - END_MARGIN and (not cut_points or c - cut_points[-1] >= args.min_scene):
                    cut_points.append(c)
        if len(cut_points) > args.max_cuts:
            step = len(cut_points) / args.max_cuts
            cut_points = [cut_points[int(i * step)] for i in range(args.max_cuts)]
        times = []
        for c in cut_points:
            for delta in (-0.12, 0.0, 0.12):
                times.append(round(min(max(0.0, c + delta), duration - END_MARGIN), 3))
        if not times:
            times = [round(duration * (i + 0.5) / 6, 3) for i in range(6)]
        how = f"{len(cut_points)} transition strips (3 frames/cut)"
    elif args.at:
        times = [min(max(0.0, float(t)), round(duration - END_MARGIN, 3)) for t in ",".join(args.at).split(",") if t.strip()]
        how = "chosen times"
    elif args.count is not None:
        if args.count < 1:
            print("--count must be 1 or more", file=sys.stderr)
            return 1
        times = [round(duration * (i + 0.5) / args.count, 3) for i in range(args.count)]
        how = f"{args.count} evenly spaced"
    else:
        cuts = scene_cuts(args.video, args.threshold)
        times = settled_times(cuts, duration, args.before, args.min_scene)
        how = f"{len(times)} scenes (cut threshold {args.threshold})"
        if len(times) < 3 and duration > 12:
            # soft fades on one ground leave no cuts to find: sample evenly instead, about every 5s
            n = max(4, min(12, round(duration / 5)))
            times = [round(duration * (i + 0.5) / n, 3) for i in range(n)]
            how = f"no clear cuts found, so {n} evenly spaced frames (pass --at for exact scenes)"

    out = args.output or args.video.with_suffix(".sheet.png")
    out.parent.mkdir(parents=True, exist_ok=True)
    cols = args.cols or (4 if args.vo_audit else (3 if args.transitions else (4 if len(times) > 12 else 3)))
    sheets: list[Path] = []
    kept: list[str] = []

    with tempfile.TemporaryDirectory() as tmp:
        if args.vo_audit:
            per_sheet = max(1, args.per_sheet)
            chunks = [vo_records[i : i + per_sheet] for i in range(0, len(vo_records), per_sheet)]
            for page_idx, chunk in enumerate(chunks, 1):
                page_out = out if len(chunks) == 1 else out.with_name(f"{out.stem}_part{page_idx}{out.suffix}")
                chunk_frames: list[Path] = []
                for idx_in_chunk, (t, tag, header, vo_text) in enumerate(chunk):
                    f = Path(tmp) / f"p{page_idx:02d}_{idx_in_chunk:03d}.png"
                    grab(args.video, t, f, tile_width, grid=args.grid)
                    annotate_vo_tile(f, header, vo_text)
                    chunk_frames.append(f)
                    if args.keep_frames:
                        folder = out.with_suffix("")
                        folder.mkdir(parents=True, exist_ok=True)
                        dest = folder / f"{tag}_{t:08.3f}s.png"
                        shutil.copy(f, dest)
                        kept.append(str(dest))
                tile(chunk_frames, min(cols, len(chunk_frames)), page_out)
                sheets.append(page_out)
        else:
            frames = []
            for i, t in enumerate(times):
                f = Path(tmp) / f"{i:03d}.png"
                grab(args.video, t, f, tile_width, grid=args.grid)
                frames.append(f)
            tile(frames, min(cols, len(frames)), out)
            sheets.append(out)
            if args.keep_frames:
                folder = out.with_suffix("")
                folder.mkdir(parents=True, exist_ok=True)
                for f, t in zip(frames, times):
                    dest = folder / f"{t:08.3f}s.png"
                    shutil.copy(f, dest)
                    kept.append(str(dest))

    if args.json:
        print(
            json.dumps(
                {
                    "video": str(args.video),
                    "sheet": str(sheets[0]),
                    "sheets": [str(s) for s in sheets],
                    "lines": len(times),
                    "times": times,
                    "frames": kept,
                },
                indent=1,
            )
        )
    else:
        print(f"{args.video.name}: {how} -> {', '.join(str(s) for s in sheets)}")
        print("  at " + ", ".join(f"{t:.1f}s" for t in times))
    return 0


if __name__ == "__main__":
    sys.exit(main())
