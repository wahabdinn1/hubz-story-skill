#!/usr/bin/env python3
"""Extract 30fps audio-driven + Indonesian vowel-shaped lip-sync data (`lip_sync.json`).

Reads an episode's narration audio + `word_pop.json` + `beats.json` and writes
`lip_sync.json` containing per-frame `[openLevel (0..3), shape (0..3), energy (0..100)]`:
  - openLevel: 0=closed, 1=slight, 2=medium, 3=wide (driven directly by real speech RMS)
  - shape:     0=closed, 1=wide (A/E), 2=round (O/U), 3=narrow (I)
  - energy:    0..100 smoothed syllable energy for synced head/hand micro-emphasis

Usage:
  python .agents/skills/hubz-story-skill/scripts/extract_lipsync.py --ep-dir projects/season-2/<ep>
  python .agents/skills/hubz-story-skill/scripts/extract_lipsync.py --ep-dir projects/season-2/<ep> --print-lines 2,6,8
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
from pathlib import Path
import numpy as np

SR = 16000
VOWEL_SHAPE = {"a": 1, "e": 1, "o": 2, "u": 2, "i": 3}
BILABIAL = {"m", "b", "p"}


def vowel_at(word: str, progress: float) -> tuple[int, bool]:
    """Return (shape 1..3, is_bilabial_closure) at normalized progress [0..1] through an Indonesian word."""
    clean = re.sub(r"[^a-z]", "", word.lower())
    if not clean:
        return 1, False
    idx = min(len(clean) - 1, max(0, int(progress * len(clean))))
    ch = clean[idx]
    if ch in BILABIAL:
        return 0, True
    if ch in VOWEL_SHAPE:
        return VOWEL_SHAPE[ch], False
    for off in range(1, len(clean)):
        if idx + off < len(clean) and clean[idx + off] in VOWEL_SHAPE:
            return VOWEL_SHAPE[clean[idx + off]], False
        if idx - off >= 0 and clean[idx - off] in VOWEL_SHAPE:
            return VOWEL_SHAPE[clean[idx - off]], False
    return 1, False


def extract_lipsync(
    audio_path: Path,
    word_pop_path: Path,
    out_path: Path,
    total_frames: int,
    fps: int = 30,
) -> list[list[int]]:
    words = json.loads(word_pop_path.read_text(encoding="utf-8"))
    raw = subprocess.check_output(
        ["ffmpeg", "-v", "error", "-i", str(audio_path), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"]
    )
    pcm = np.frombuffer(raw, dtype=np.float32)

    spf = SR / fps
    rms = np.zeros(total_frames, dtype=np.float32)
    for f in range(total_frames):
        s = int(round(f * spf))
        e = min(len(pcm), int(round((f + 1) * spf)))
        if e > s:
            seg = pcm[s:e]
            rms[f] = float(np.sqrt(np.mean(seg * seg) + 1e-12))

    active_vals = rms[rms > 0.008]
    ref = float(np.percentile(active_vals, 92)) if len(active_vals) else 0.1
    norm_rms = np.clip(rms / max(ref, 1e-4), 0.0, 1.0)
    smooth_rms = np.convolve(norm_rms, np.array([0.22, 0.56, 0.22], dtype=np.float32), mode="same")

    w_idx = 0
    frames_out: list[list[int]] = []
    for f in range(total_frames):
        t = (f + 0.5) / fps
        while w_idx + 1 < len(words) and words[w_idx]["end"] < t:
            w_idx += 1
        w = words[w_idx] if w_idx < len(words) else None
        in_word = w is not None and (w["start"] - 0.02 <= t <= w["end"] + 0.02)

        e_val = float(smooth_rms[f])
        if not in_word or e_val < 0.08:
            frames_out.append([0, 0, int(round(e_val * 100))])
            continue

        dur = max(0.04, float(w["end"]) - float(w["start"]))
        prog = float(np.clip((t - float(w["start"])) / dur, 0.0, 0.999))
        shape, is_bilab = vowel_at(w["word"], prog)

        if is_bilab and e_val < 0.55:
            open_lvl = 0
            shape = 0
        elif e_val < 0.24:
            open_lvl = 1
        elif e_val < 0.58:
            open_lvl = 2
        else:
            open_lvl = 3

        frames_out.append([open_lvl, shape, int(round(e_val * 100))])

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(frames_out, separators=(",", ":")), encoding="utf-8")
    return frames_out


def main() -> None:
    ap = argparse.ArgumentParser(description="Extract 30fps audio-driven + Indonesian vowel lip-sync JSON.")
    ap.add_argument("--ep-dir", type=Path, help="Episode directory containing audio/narration.mp3 and remotion/src/{beats,word_pop}.json")
    ap.add_argument("--audio", type=Path, help="Explicit narration audio path")
    ap.add_argument("--beats", type=Path, help="Explicit beats.json path")
    ap.add_argument("--word-pop", type=Path, help="Explicit word_pop.json path")
    ap.add_argument("--out", type=Path, help="Explicit output lip_sync.json path")
    ap.add_argument("--fps", type=int, default=30, help="Frame rate (default 30)")
    ap.add_argument("--print-lines", type=str, default="", help="Optional comma-separated line numbers to print word timings for talkRanges")
    args = ap.parse_args()

    ep_dir = args.ep_dir.resolve() if args.ep_dir else None
    audio_path = args.audio or (ep_dir / "audio" / "narration.mp3" if ep_dir else None)
    beats_path = args.beats or (ep_dir / "remotion" / "src" / "beats.json" if ep_dir else None)
    words_path = args.word_pop or (ep_dir / "remotion" / "src" / "word_pop.json" if ep_dir else None)
    out_path = args.out or (ep_dir / "remotion" / "src" / "lip_sync.json" if ep_dir else None)

    if not all([audio_path, beats_path, words_path, out_path]):
        ap.error("Provide --ep-dir or all of --audio, --beats, --word-pop, --out.")

    beats = json.loads(beats_path.read_text(encoding="utf-8"))
    fps = int(beats.get("fps", args.fps))
    total_frames = int(beats.get("totalFrames", round(float(beats["durationSec"]) * fps)))

    frames_out = extract_lipsync(audio_path, words_path, out_path, total_frames, fps=fps)
    print(f"LIP_SYNC_OK frames={len(frames_out)} fps={fps} bytes={out_path.stat().st_size} out={out_path}")

    if args.print_lines.strip():
        words = json.loads(words_path.read_text(encoding="utf-8"))
        for raw_ln in args.print_lines.split(","):
            raw_ln = raw_ln.strip()
            if not raw_ln.isdigit():
                continue
            ln = int(raw_ln)
            lwords = [w for w in words if w.get("line") == ln]
            print(f"L{ln:02d}: " + " ".join(f"{w['word']}[{w['start']:.2f}-{w['end']:.2f}]" for w in lwords))


if __name__ == "__main__":
    main()
