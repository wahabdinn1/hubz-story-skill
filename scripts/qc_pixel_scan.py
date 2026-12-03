#!/usr/bin/env python3
"""
Reusable B6+ v4 Formal QC helper:
  1. 1-fps pixel anomaly scanner (bright whiteout, dark frames, green/magenta chroma leaks)
  2. publishing/metadata.md copy linter (0 em-dashes, 0 phonetic leaks, 0 uppercase hashtags)

Usage:
  python qc_pixel_scan.py --video path/to/final.mp4
  python qc_pixel_scan.py --metadata path/to/publishing/metadata.md
"""

import argparse
import re
import subprocess
import sys
import tempfile
from pathlib import Path
import numpy as np
from PIL import Image


def scan_video(mp4_path: Path, ignore_secs: set[int] | None = None) -> bool:
    ignore_secs = ignore_secs or set()
    with tempfile.TemporaryDirectory() as td:
        subprocess.run(
            ["ffmpeg", "-hide_banner", "-loglevel", "error", "-i", str(mp4_path), "-vf", "fps=1,scale=270:480", f"{td}/f_%03d.png"],
            check=True,
        )
        files = sorted(Path(td).glob("f_*.png"))
        bright, dark, green_leak, mag_leak = [], [], [], []
        for i, f in enumerate(files):
            arr = np.array(Image.open(f).convert("RGB")).astype(np.float32)
            mean_luma = float(arr.mean())
            if i not in ignore_secs:
                if mean_luma > 235:
                    bright.append((i, round(mean_luma, 1)))
                if mean_luma < 14:
                    dark.append((i, round(mean_luma, 1)))
            g_ex = float(((arr[:, :, 1] - np.maximum(arr[:, :, 0], arr[:, :, 2])) > 75).mean())
            m_ex = float(((np.minimum(arr[:, :, 0], arr[:, :, 2]) - arr[:, :, 1]) > 75).mean())
            if g_ex > 0.01:
                green_leak.append((i, round(g_ex * 100, 2)))
            if m_ex > 0.01:
                mag_leak.append((i, round(m_ex * 100, 2)))

        def filter_transition_dips(hits: list[tuple[int, float]], hard_fn) -> tuple[list[tuple[int, float]], list[tuple[int, float]]]:
            idx_set = {sec for sec, _ in hits}
            hard, soft = [], []
            for sec, val in hits:
                consecutive = (sec - 1 in idx_set) or (sec + 1 in idx_set)
                if consecutive or hard_fn(val):
                    hard.append((sec, val))
                else:
                    soft.append((sec, val))
            return hard, soft

        hard_bright, soft_bright = filter_transition_dips(bright, lambda v: v > 250.0)
        hard_dark, soft_dark = filter_transition_dips(dark, lambda v: v < 3.0)
        print(
            f"1FPS_SCAN frames={len(files)} bright={hard_bright} dark={hard_dark} "
            f"transition_warn_bright={soft_bright} transition_warn_dark={soft_dark} "
            f"green_leak={green_leak} mag_leak={mag_leak}"
        )
        return not (hard_bright or hard_dark or green_leak or mag_leak)


def lint_metadata(md_path: Path) -> bool:
    text = md_path.read_text(encoding="utf-8")
    em = text.count("\u2014")
    phon = len(re.findall(r"awloh|rosululloh|sholat|sholeh|al-kuran", text, re.I))
    tags = re.findall(r"(?m)(?:^|\s)(#[A-Za-z0-9_]+)", text)
    up_tags = [t for t in tags if t != t.lower()]
    forbidden = [t for t in tags if t.lower() in {"#fyp", "#viral", "#reels", "#foryou", "#foryoupage"}]
    # Catch YouTube Shorts timeline timestamps (00:00 etc.) inside fenced blocks
    timelines = re.findall(r"(?m)^\s*0\d:\d{2}\s+\S+", text)
    has_pinned = bool(re.search(r"(?im)^##\s*4\.\s*(pinned|first)\s+comment", text))
    has_checklist = bool(re.search(r"(?im)^##\s*5\.\s*pre-publish\s+checklist", text))

    # Hubz Publisher (local-social-publisher) parser contract checks:
    # Separate H3 headings for YouTube Titles & Description + inline backtick Tags backend line.
    has_yt_titles = bool(re.search(r"(?ims)^###\s+YouTube\s+Shorts[^\n]*Judul[^\n]*\n+```(?:text)?\n.+?\n```", text))
    has_yt_desc = bool(re.search(r"(?ims)^###\s+YouTube\s+Shorts[^\n]*Deskripsi[^\n]*\n+```(?:text)?\n.+?\n```", text))
    has_yt_tags = bool(re.search(r"(?im)^\*\*Tags\s+backend\s+YouTube\s+Studio[^\n]*\*\*\s*\n+`[^`\n]+,[^`\n]+`", text))
    has_ig = bool(re.search(r"(?im)^###\s+Instagram\s+Reels\b", text))
    has_fb = bool(re.search(r"(?im)^###\s+Facebook\b", text))
    has_tt = bool(re.search(r"(?im)^###\s+TikTok\b", text))
    pinned_sec = re.search(
        r"(?is)(?:^|\r?\n)##\s+(?:\d+\.\s+)?Pinned Comment[^\r\n]*\r?\n([\s\S]*?)(?=\r?\n---|\r?\n##\s+|$)",
        text,
    )
    has_pinned_bq = bool(
        pinned_sec and any(ln.strip().startswith(">") and len(ln.strip()) > 2 for ln in pinned_sec.group(1).splitlines())
    )

    parser_missing = [
        name
        for name, ok_flag in (
            ("H3_YT_Judul", has_yt_titles),
            ("H3_YT_Deskripsi", has_yt_desc),
            ("YT_Tags_backend_inline", has_yt_tags),
            ("H3_Instagram", has_ig),
            ("H3_Facebook", has_fb),
            ("H3_TikTok", has_tt),
            ("Pinned_Comment_blockquote", has_pinned_bq),
        )
        if not ok_flag
    ]
    print(
        f"METADATA_LINT em_dashes={em} phonetic_leaks={phon} total_tags={len(tags)} "
        f"uppercase_tags={up_tags} forbidden_tags={forbidden} timelines={len(timelines)} "
        f"pinned_section={has_pinned} checklist_section={has_checklist} "
        f"publisher_contract_missing={parser_missing}"
    )
    return (
        em == 0
        and phon == 0
        and len(up_tags) == 0
        and len(forbidden) == 0
        and len(timelines) == 0
        and has_pinned
        and has_checklist
        and len(parser_missing) == 0
    )


def main():
    ap = argparse.ArgumentParser(description="Hubz Story v6.2 pixel anomaly scanner & metadata linter")
    ap.add_argument("--video", help="Path to rendered final MP4")
    ap.add_argument("--metadata", help="Path to publishing/metadata.md")
    ap.add_argument(
        "--ignore-sec",
        default="",
        help="Optional comma-separated 0-based seconds to skip luma checks on intentional transitions (e.g. '7,14')",
    )
    args = ap.parse_args()

    if not args.video and not args.metadata:
        ap.error("Provide --video and/or --metadata")

    ignore_secs = {int(s.strip()) for s in args.ignore_sec.split(",") if s.strip()}

    ok = True
    if args.video:
        ok = scan_video(Path(args.video), ignore_secs=ignore_secs) and ok
    if args.metadata:
        ok = lint_metadata(Path(args.metadata)) and ok

    if not ok:
        print("QC_CHECK_FAILED")
        sys.exit(1)
    print("QC_CHECK_PASS")


if __name__ == "__main__":
    main()
