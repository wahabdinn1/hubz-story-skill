#!/usr/bin/env python3
"""Hubz Story v6 Portable Indonesian Storytelling VO Generator (Gemini 2.5 Flash TTS).

Channel standard:
  - Default preset: `charon-cinema` (voice `Charon`, `atempo=1.02`, natural breaths preserved
    `trim_pause_s=0.0`, `--chunk-lines 6`, `--chunk-pause 0.55`, optional `--pause-after "2:1.2,10:1.8"`,
    `-14 LUFS` loudnorm).
  - Supports Season 2 pillars (`--pillar sejarah|sains`) with zero hardcoded OS paths.
"""

from __future__ import annotations

import argparse
import base64
import json
import subprocess
import sys
import time
import urllib.error
import urllib.request
import wave
from pathlib import Path

from _paths import load_env_value

MODEL_ID = "gemini-2.5-flash-preview-tts"

PILLAR_TONE = {
    "islamic": (
        "Bacakan kisah Islami dan sejarah para nabi berikut dalam bahasa Indonesia yang fasih, lembut, hangat, "
        "penuh adab dan kekhusyukan seperti pendongeng dokumenter sinematik (~130-135 WPM). "
        "Buka dengan tenang namun langsung memikat di kalimat pertama, jaga dinamika emosional saat ujian dan mukjizat, "
        "beri jeda napas yang hikmat sebelum klimaks, dan tutup dengan nada reflektif yang menyentuh hati. "
        "Ucapkan nama para nabi, tokoh Islam, dan istilah Arab dengan makhraj yang jelas dan natural."
    ),
    "sejarah": (
        "Bacakan narasi sejarah dunia berikut dalam bahasa Indonesia yang fasih, sinematik, hangat, "
        "dan penuh ketegangan dramatis seperti narator dokumenter pendek (~130-135 WPM). "
        "Jangan terburu-buru. Mulai langsung tegas dan memancing rasa penasaran di kalimat pertama, "
        "jaga dinamika naik-turun saat konflik sejarah, beri jeda napas alami antar kalimat (0.7-1.1 detik), "
        "dan tutup dengan nada reflektif yang mendalam. Ucapkan nama tempat, tokoh sejarah, dan angka secara jernih."
    ),
    "sains": (
        "Bacakan narasi sains populer berikut dalam bahasa Indonesia yang fasih, jernih, penuh rasa ingin tahu, "
        "dan memikat seperti narator sains sinematik (~130-135 WPM). "
        "Buka dengan energi rasa penasaran yang tajam di 3 detik pertama, jelaskan mekanisme sebab-akibat dengan "
        "artikulasi jelas dan jeda napas alami antar gagasan, beri jeda hening sejenak sebelum fakta puncak, "
        "dan tutup dengan nada hangat yang membuat pendengar terpukau. Ucapkan istilah sains dan satuan angka secara fasih."
    ),
}

PRESETS = {
    "charon-cinema": {"voice": "Charon", "atempo": 1.02, "trim_pause_s": 0.0},
    "charon-snappy": {"voice": "Charon", "atempo": 1.12, "trim_pause_s": 0.35},
    "enceladus-warm": {"voice": "Enceladus", "atempo": 1.0, "trim_pause_s": 0.0},
}


def probe_duration(path: Path) -> float:
    r = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
        capture_output=True,
        text=True,
        check=True,
    )
    return float(r.stdout.strip())


def load_gemini_key_pool(env_file: Path | None) -> list[tuple[str, str]]:
    pool: list[tuple[str, str]] = []
    seen: set[str] = set()
    for name in ("GEMINI_API_KEY", "GEMINI_API_KEY_1", "GEMINI_API_KEY_2", "GEMINI_API_KEY_3"):
        val = load_env_value(name, env_path=env_file)
        if val and val not in seen:
            seen.add(val)
            pool.append((name, val))
    return pool


def call_gemini_tts(api_keys: list[tuple[str, str]], prompt: str, voice_name: str, retries: int = 2) -> bytes:
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voice_name}}},
        },
    }
    body = json.dumps(payload).encode("utf-8")
    last_err: Exception | None = None
    for key_name, api_key in api_keys:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL_ID}:generateContent?key={api_key}"
        for attempt in range(1, retries + 1):
            req = urllib.request.Request(url, data=body, headers={"Content-Type": "application/json"}, method="POST")
            try:
                with urllib.request.urlopen(req, timeout=120) as resp:
                    data = json.loads(resp.read().decode("utf-8"))
                parts = data.get("candidates", [{}])[0].get("content", {}).get("parts", [])
                for part in parts:
                    inline = part.get("inlineData") or part.get("inline_data")
                    if inline and inline.get("data"):
                        return base64.b64decode(inline["data"])
                raise RuntimeError(f"Empty audio payload from Gemini TTS ({key_name}): {str(data)[:300]}")
            except urllib.error.HTTPError as e:
                err_text = e.read().decode("utf-8", errors="ignore")[:400]
                last_err = RuntimeError(f"Gemini TTS HTTP {e.code} ({key_name}): {err_text}")
                if e.code == 429:
                    print(f"  [429] {key_name} quota exhausted; rotating to next key...", flush=True)
                    break
                if e.code in (500, 502, 503, 504) and attempt < retries:
                    time.sleep(3.0 * attempt)
                    continue
                raise last_err from None
            except Exception as e:
                last_err = e
                if attempt < retries:
                    time.sleep(3.0 * attempt)
                    continue
                raise
    assert last_err is not None
    raise last_err


def master_audio(raw_wav: Path, out_mp3: Path, atempo: float, trim_pause_s: float) -> None:
    filters: list[str] = []
    if abs(atempo - 1.0) > 1e-3:
        filters.append(f"atempo={atempo:.2f}")
    if trim_pause_s > 0:
        filters.append(
            f"silenceremove=stop_periods=-1:stop_duration={trim_pause_s:.2f}:stop_threshold=-42dB:detection=peak"
        )
    filters.append("loudnorm=I=-14:TP=-1.5:LRA=9")
    out_mp3.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", str(raw_wav), "-af", ",".join(filters), "-ar", "44100", "-b:a", "192k", str(out_mp3)],
        check=True,
    )


def main() -> int:
    ap = argparse.ArgumentParser(description="Generate Hubz Story v6 Indonesian VO via Gemini 2.5 Flash TTS")
    ap.add_argument("--script", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--pillar", choices=sorted(PILLAR_TONE.keys()), default="sejarah")
    ap.add_argument("--preset", choices=sorted(PRESETS.keys()), default="charon-cinema")
    ap.add_argument("--director-note", type=str, default="")
    ap.add_argument("--chunk-lines", type=int, default=6)
    ap.add_argument("--chunk-pause", type=float, default=0.55)
    ap.add_argument("--pause-after", type=str, default="", help="1-based 'line:sec,line:sec' (e.g. '2:1.2,10:1.8')")
    ap.add_argument("--atempo", type=float, default=None)
    ap.add_argument("--env-file", type=Path, default=None)
    ap.add_argument("--keep-raw", action="store_true")
    args = ap.parse_args()

    if not args.script.exists():
        print(f"ERROR: Script file not found: {args.script}", file=sys.stderr)
        return 1

    pause_map: dict[int, float] = {}
    if args.pause_after.strip():
        for pair in args.pause_after.split(","):
            pair = pair.strip()
            if not pair:
                continue
            if ":" not in pair:
                ap.error(f"Invalid --pause-after item {pair!r}; expected 'line:sec' (e.g. '2:1.2,10:1.8').")
            ln_s, sec_s = pair.split(":", 1)
            try:
                ln_idx = int(ln_s.strip())
                sec_val = float(sec_s.strip())
            except ValueError:
                ap.error(f"Invalid --pause-after item {pair!r}; expected integer line number and float seconds.")
            if ln_idx < 1:
                ap.error(f"Invalid --pause-after line {ln_idx}; line numbers are 1-based.")
            pause_map[ln_idx] = max(0.0, sec_val)

    api_keys = load_gemini_key_pool(args.env_file)
    if not api_keys:
        print("ERROR: GEMINI_API_KEY not found in .env or environment.", file=sys.stderr)
        return 1

    lines = [ln.strip() for ln in args.script.read_text(encoding="utf-8").splitlines() if ln.strip()]
    word_count = len("\n".join(lines).split())
    cfg = PRESETS[args.preset]
    atempo = args.atempo if args.atempo is not None else cfg["atempo"]

    direction = PILLAR_TONE[args.pillar]
    if args.director_note.strip():
        direction = f"{direction} Arahan khusus episode ini: {args.director_note.strip()}"

    chunks_with_pause: list[tuple[str, float]] = []
    buf: list[str] = []
    for idx_1, ln in enumerate(lines, start=1):
        buf.append(ln)
        explicit_pause = pause_map.get(idx_1)
        hit_limit = args.chunk_lines > 0 and len(buf) >= args.chunk_lines
        is_last = idx_1 == len(lines)
        if explicit_pause is not None or hit_limit or is_last:
            gap = 0.0 if is_last else (explicit_pause if explicit_pause is not None else args.chunk_pause)
            chunks_with_pause.append(("\n".join(buf), gap))
            buf = []

    pcm_parts: list[bytes] = []
    for ci, (ch, gap_s) in enumerate(chunks_with_pause, 1):
        print(f"[VO {ci}/{len(chunks_with_pause)}] Generating {len(ch.split())} words ({cfg['voice']}/{args.pillar})...", flush=True)
        pcm_parts.append(call_gemini_tts(api_keys, f"{direction}:\n\n{ch}", cfg["voice"]))
        if gap_s > 0:
            pcm_parts.append(b"\x00\x00" * int(24000 * gap_s))
        if ci < len(chunks_with_pause):
            time.sleep(2.0)

    raw_wav = args.out.with_name(f"_{args.out.stem}_raw_gemini.wav")
    raw_wav.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(raw_wav), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(24000)
        wf.writeframes(b"".join(pcm_parts))

    raw_dur = probe_duration(raw_wav)
    master_audio(raw_wav, args.out, atempo=atempo, trim_pause_s=cfg["trim_pause_s"])
    final_dur = probe_duration(args.out)
    if not args.keep_raw:
        raw_wav.unlink(missing_ok=True)

    wpm = (word_count / final_dur) * 60.0 if final_dur > 0 else 0.0
    print(f"GEMINI_VO_PASS pillar={args.pillar} preset={args.preset} words={word_count} raw={raw_dur:.2f}s final={final_dur:.2f}s wpm={wpm:.1f} out={args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
