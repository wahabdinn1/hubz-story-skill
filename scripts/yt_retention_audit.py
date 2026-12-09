#!/usr/bin/env python3
"""Read a YouTube Studio audience-retention CSV export and locate viewer drop-offs.

Adapted from `Jakeschincariol/youtube-agent-skill` (`skills/yt-retention/retention.py`)
with a built-in standalone SRT/VTT parser so `--transcript` requires zero sibling files.

Usage:
    python .agents/skills/hubz-story-skill/scripts/yt_retention_audit.py retention.csv
    python .agents/skills/hubz-story-skill/scripts/yt_retention_audit.py retention.csv --duration 960 --transcript out/subtitles_id.srt
    python .agents/skills/hubz-story-skill/scripts/yt_retention_audit.py retention.csv --json

Export from YouTube Studio:
    Analytics -> Video -> Engagement -> Audience retention chart -> Download CSV.

Reports three distinct issues:
    HOOK LEAK   percentage lost in the first 30 seconds (target <25% healthy)
    CLIFFS      steep single-moment drops (mapped to exact spoken lines via --transcript)
    SLIDE       steady bleed rate across the middle (pacing/cutting signal)
"""
from __future__ import annotations

import argparse
import csv
import json
import re
import sys
from pathlib import Path

_TS_RE = re.compile(
    r"(\d{1,2}:)?(\d{2}):(\d{2})[,.](\d{3})\s*-->\s*(\d{1,2}:)?(\d{2}):(\d{2})[,.](\d{3})"
)


def _to_sec(h: str | None, m: str, s: str, ms: str) -> float:
    hours = int(h[:-1]) if h else 0
    return hours * 3600 + int(m) * 60 + int(s) + int(ms) / 1000.0


def load_srt_cues(path: Path) -> list[tuple[float, float, str]]:
    """Parse standard .srt or .vtt files into (start_sec, end_sec, text) tuples."""
    raw = path.read_text(encoding="utf-8-sig", errors="replace")
    cues: list[tuple[float, float, str]] = []
    for block in re.split(r"\r?\n\r?\n+", raw.strip()):
        lines = [ln.strip() for ln in block.splitlines() if ln.strip()]
        ts_idx = next((i for i, ln in enumerate(lines) if "-->" in ln), None)
        if ts_idx is None:
            continue
        m = _TS_RE.search(lines[ts_idx])
        if not m:
            continue
        start = _to_sec(m.group(1), m.group(2), m.group(3), m.group(4))
        end = _to_sec(m.group(5), m.group(6), m.group(7), m.group(8))
        text = " ".join(lines[ts_idx + 1 :])
        text = re.sub(r"<[^>]+>", "", text).strip()
        if text:
            cues.append((start, end, text))
    return cues


def load_csv(path: Path) -> list[tuple[float, float]]:
    rows: list[tuple[float, float]] = []
    with path.open(newline="", encoding="utf-8-sig", errors="replace") as fh:
        for row in csv.reader(fh):
            vals: list[float] = []
            for cell in row:
                cleaned = cell.strip().replace("%", "").replace(",", "")
                try:
                    vals.append(float(cleaned))
                except ValueError:
                    pass
            if len(vals) >= 2:
                rows.append((vals[0], vals[1]))
    return rows


def analyze_retention(
    csv_path: Path,
    *,
    duration: float | None = None,
    transcript: Path | None = None,
) -> dict:
    rows = load_csv(csv_path)
    if len(rows) < 8:
        raise ValueError(f"Could not read at least 8 numeric data points from {csv_path}")

    xs = [r[0] for r in rows]
    ys = [r[1] for r in rows]
    pct_axis = max(xs) <= 100.5

    def at_sec(x: float) -> float | None:
        if not pct_axis:
            return x
        return (x / 100.0 * duration) if duration else None

    start = ys[0] or 100.0
    cutoff = 30.0 if not pct_axis else (30.0 / duration * 100.0 if duration else 10.0)
    hook_end = min((y for x, y in rows if x <= cutoff), default=start)
    hook_leak = start - hook_end

    drops: list[tuple[float, float, float, float]] = []
    for i in range(1, len(rows)):
        lost = ys[i - 1] - ys[i]
        span = xs[i] - xs[i - 1] or 1.0
        drops.append((lost / span, xs[i - 1], xs[i], lost))
    drops.sort(reverse=True)

    cliffs = []
    for _, a1, b1, lost in drops[:5]:
        if lost > 0.8:
            sec = at_sec(a1)
            cliffs.append({
                "from": round(a1, 2),
                "to": round(b1, 2),
                "lost": round(lost, 2),
                "at_seconds": round(sec, 1) if sec is not None else None,
            })

    mid = [rate for rate, x0, _, _ in drops if x0 > cutoff]
    slide = sum(mid) / len(mid) if mid else 0.0

    said: dict[str, str] = {}
    if transcript and transcript.is_file():
        cues = load_srt_cues(transcript)
        for c in cliffs:
            t = c["at_seconds"]
            if t is None:
                continue
            near = [q[2] for q in cues if q[0] <= t + 4.0 and q[1] >= t - 4.0]
            if near:
                said[str(c["from"])] = " ".join(near)[:140]

    return {
        "file": str(csv_path),
        "points": len(rows),
        "start": round(start, 2),
        "end": round(ys[-1], 2),
        "hook_leak": round(hook_leak, 2),
        "cliffs": cliffs,
        "slide_per_unit": round(slide, 3),
        "said": said,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Analyze YouTube Studio audience-retention CSV exports (HOOK LEAK, CLIFFS, SLIDE)"
    )
    parser.add_argument("csv_file", type=Path, help="YouTube Studio Audience Retention CSV file")
    parser.add_argument("--duration", type=float, help="Total video duration in seconds (for percentage-axis CSVs)")
    parser.add_argument("--transcript", type=Path, help="Optional .srt/.vtt file to print exact lines at each cliff")
    parser.add_argument("--json", action="store_true", help="Output machine-readable JSON")
    args = parser.parse_args(argv)

    if not args.csv_file.is_file():
        print(f"ERROR: CSV file not found: {args.csv_file}", file=sys.stderr)
        return 1

    try:
        out = analyze_retention(args.csv_file, duration=args.duration, transcript=args.transcript)
    except ValueError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1

    if args.json:
        print(json.dumps(out, indent=2, ensure_ascii=False))
        return 0

    verdict = "healthy" if out["hook_leak"] < 25 else ("leaking" if out["hook_leak"] < 40 else "severe")
    print(f"\n  {out['file']}   {out['points']} points   {out['start']:.1f}% -> {out['end']:.1f}%\n")
    print(f"  HOOK LEAK   {out['hook_leak']:.1f}% lost in opening   [{verdict}]")
    print("              Under 25% is healthy. Fix the opening lines first when leaking.\n")
    print("  CLIFFS      steepest drop-off moments")
    for c in out["cliffs"]:
        where = f"{c['at_seconds']:.0f}s" if c["at_seconds"] is not None else f"{c['from']}"
        quote = out["said"].get(str(c["from"]), "")
        suffix = f'   "{quote}"' if quote else ""
        print(f"    -{c['lost']:5.1f}%  at {where:>8}{suffix}")
    if not out["cliffs"]:
        print("    none steeper than 0.8% (drop is steady slide, not single cliffs)")
    print(f"\n  SLIDE       {out['slide_per_unit']:.3f}% per unit across middle")
    print("              Flat slide signals pacing; tighten cuts before rewriting.\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
