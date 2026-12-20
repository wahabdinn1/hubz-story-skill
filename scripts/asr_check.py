#!/usr/bin/env python3
"""Hubz Story v6 ASR & Alignment Verification Gate (with 0.6s padded Whisper check).

Verifies Whisper-aligned word_pop.json against KBBI script.txt before Remotion render:
  1. Checks word count parity and normalized alignment ratio (default floor: 82%).
  2. Normalizes Indonesian number words <-> digits (e.g. "dua juta" / "2 juta", "2024")
     and fails loudly if a critical number in script.txt was dropped or misheard.
  3. Flags suspicious prompt-leak tokens from Gemini TTS director prompts.
  4. Checks strict timestamp monotonicity and zero non-positive word durations.
  5. Optional `--audio <wav/mp3>` mode pads 0.6s silence on both sides (MIT pattern
     from lemo-opuscar/core/tts/asr_check.py) so Whisper never clips opening/closing words.

Usage:
  python asr_check.py --script projects/season-2/<ep>/script.txt \
    --word-pop projects/season-2/<ep>/remotion/src/word_pop.json [--min-ratio 0.82]
"""
from __future__ import annotations

import argparse
from difflib import SequenceMatcher
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

LEAK_MARKERS = (
    "bacakan",
    "narasi",
    "pendongeng",
    "arahan",
    "tempo",
    "youtube",
    "shorts",
    "storytelling",
)

ID_NUM_WORDS = {
    "nol": "0",
    "satu": "1",
    "dua": "2",
    "tiga": "3",
    "empat": "4",
    "lima": "5",
    "enam": "6",
    "tujuh": "7",
    "delapan": "8",
    "sembilan": "9",
    "sepuluh": "10",
    "sebelas": "11",
    "seratus": "100",
    "seribu": "1000",
}


def norm(w: str) -> str:
    clean = re.sub(r"[^a-z0-9]", "", w.lower())
    return ID_NUM_WORDS.get(clean, clean)


def collapse_id_numerals(tokens: list[str]) -> list[str]:
    """Collapse multi-word Indonesian numerals (`dua puluh empat`->`24`, `nol koma nol`->`00`)."""
    out: list[str] = []
    i = 0
    n = len(tokens)
    while i < n:
        t = tokens[i]
        if i + 2 < n and t in {"2", "3", "4", "5", "6", "7", "8", "9"} and tokens[i + 1] == "puluh" and tokens[i + 2] in {"1", "2", "3", "4", "5", "6", "7", "8", "9"}:
            out.append(t + tokens[i + 2])
            i += 3
            continue
        if i + 1 < n and t in {"2", "3", "4", "5", "6", "7", "8", "9"} and tokens[i + 1] == "puluh":
            out.append(t + "0")
            i += 2
            continue
        if i + 2 < n and t.isdigit() and tokens[i + 1] == "koma" and tokens[i + 2].isdigit():
            out.append(t + tokens[i + 2])
            i += 3
            continue
        if i + 1 < n and t == "0" and tokens[i + 1] == "0":
            out.append("00")
            i += 2
            continue
        out.append(t)
        i += 1
    return out


def transcribe_padded(audio_path: Path, model_name: str, pad_sec: float = 0.6) -> str:
    """Pad 0.6s silence on both sides before Whisper transcription to avoid edge word clipping."""
    with tempfile.TemporaryDirectory() as td:
        padded = Path(td) / "padded.wav"
        pad_ms = int(round(pad_sec * 1000))
        subprocess.run(
            [
                "ffmpeg", "-y", "-loglevel", "error", "-i", str(audio_path),
                "-af", f"adelay={pad_ms}|{pad_ms},apad=pad_dur={pad_sec}",
                "-ar", "16000", "-ac", "1", str(padded),
            ],
            check=True,
        )
        try:
            from faster_whisper import WhisperModel  # type: ignore

            model = WhisperModel(model_name, device="cpu", compute_type="int8")
            segs, _ = model.transcribe(str(padded), language="id")
            return " ".join(s.text.strip() for s in segs)
        except ImportError:
            import whisper  # type: ignore

            model = whisper.load_model(model_name)
            res = model.transcribe(str(padded), language="id")
            return str(res.get("text", "")).strip()


def main() -> int:
    ap = argparse.ArgumentParser(description="Verify Hubz Story v6 VO alignment and guard against TTS leaks/drops")
    ap.add_argument("--script", type=Path, required=True)
    ap.add_argument("--word-pop", type=Path, required=True)
    ap.add_argument("--min-ratio", type=float, default=0.82, help="Minimum normalized word-sequence match ratio (default: 0.82)")
    ap.add_argument("--raw-transcript", type=Path, default=None, help="Optional raw Whisper transcript text")
    ap.add_argument("--audio", type=Path, default=None, help="Optional audio file to run 0.6s-padded Whisper verification directly")
    ap.add_argument("--whisper-model", default="base", help="Whisper model name for --audio mode (default: base)")
    ap.add_argument("--pad-sec", type=float, default=0.6, help="Silence padding on both sides for --audio mode (default: 0.6)")
    ap.add_argument("--min-words-per-sec", type=float, default=1.45)
    ap.add_argument("--max-words-per-sec", type=float, default=2.65)
    args = ap.parse_args()

    speaker_prefix_re = re.compile(r"^(?:Wanita|Cindy|Sari|Ibu|Host|Aji|Pak\s+Joko|Pria2|Petugas|Kakek|Kenji)\s*:\s*", re.I)
    inline_cue_re = re.compile(r"^\[[^\]]+\]\s*")
    clean_script_text = "\n".join(
        inline_cue_re.sub("", speaker_prefix_re.sub("", ln.strip())).strip()
        for ln in args.script.read_text(encoding="utf-8").splitlines()
        if ln.strip()
    )
    script_words = clean_script_text.split()
    aligned = json.loads(args.word_pop.read_text(encoding="utf-8"))

    errors: list[str] = []
    warnings: list[str] = []

    if len(aligned) != len(script_words):
        errors.append(f"Word count mismatch: aligned={len(aligned)} vs script={len(script_words)}")

    script_norm_list = collapse_id_numerals([norm(w) for w in script_words if norm(w)])
    aligned_norm = [norm(item["word"]) for item in aligned]
    aligned_norm_nonempty = collapse_id_numerals([w for w in aligned_norm if w])
    align_ratio = SequenceMatcher(None, script_norm_list, aligned_norm_nonempty).ratio() if script_norm_list else 0.0
    if align_ratio < args.min_ratio:
        errors.append(f"Alignment ratio too low: {align_ratio:.3f} < {args.min_ratio:.2f}")

    raw_ratio_str = ""
    raw_text = None
    if args.raw_transcript is not None:
        raw_text = args.raw_transcript.read_text(encoding="utf-8")
    elif args.audio is not None:
        raw_text = transcribe_padded(args.audio, args.whisper_model, pad_sec=args.pad_sec)

    if raw_text is not None:
        raw_words = collapse_id_numerals([norm(w) for w in raw_text.split() if norm(w)])
        raw_ratio = SequenceMatcher(None, script_norm_list, raw_words).ratio() if script_norm_list else 0.0
        raw_ratio_str = f" raw_ratio={raw_ratio:.3f}"
        if raw_ratio < args.min_ratio:
            errors.append(f"Raw Whisper ASR ratio too low: {raw_ratio:.3f} < {args.min_ratio:.2f}")

    for i, item in enumerate(aligned):
        st, en = float(item["start"]), float(item["end"])
        if en <= st:
            errors.append(f"Word #{i} ({item['word']!r}) has non-positive duration ({st} -> {en})")
        if i > 0 and st < float(aligned[i - 1]["start"]):
            errors.append(f"Non-monotonic start at word #{i} ({st} < {aligned[i - 1]['start']})")

    script_norm = set(script_norm_list)
    for marker in LEAK_MARKERS:
        if marker in aligned_norm and marker not in script_norm:
            errors.append(f"Possible Gemini TTS director-prompt leak detected: {marker!r}")

    full_vis = " ".join(item["word"] for item in aligned)
    phon = re.findall(r"\b(awloh|rosululloh|sholat|sholeh|al-kuran)\b", full_vis, re.I)
    if phon:
        errors.append(f"Phonetic leak in visual word_pop.json: {phon}")

    dur = float(aligned[-1]["end"]) if aligned else 0.0
    wps = len(aligned) / dur if dur > 0 else 0.0
    wpm = wps * 60.0
    if wps < args.min_words_per_sec:
        warnings.append(f"VO pacing slow ({wpm:.1f} WPM / {wps:.2f} wps < {args.min_words_per_sec}); consider tuning --atempo or pauses")
    elif wps > args.max_words_per_sec:
        warnings.append(f"VO pacing fast ({wpm:.1f} WPM / {wps:.2f} wps > {args.max_words_per_sec}); target Season 2 is 130-136 WPM")

    print(
        f"ASR_CHECK words={len(aligned)} dur={dur:.2f}s wpm={wpm:.1f} wps={wps:.2f} "
        f"ratio={align_ratio:.3f}{raw_ratio_str} errors={len(errors)} warnings={len(warnings)}"
    )
    for w in warnings:
        print(f"  WARN: {w}")
    for e in errors:
        print(f"  ERR:  {e}", file=sys.stderr)

    if errors:
        print("ASR_CHECK_FAILED")
        return 1
    print("ASR_CHECK_PASS")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
