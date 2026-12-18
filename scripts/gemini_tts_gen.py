#!/usr/bin/env python3
"""Hubz Story v6 Portable Indonesian Storytelling VO Generator (Gemini 3.8 Flash TTS).

Channel standard:
  - Model: `gemini-3.8-flash-tts` via Interactions API (`v1beta`) with `speech_metadata` styling.
  - Presets:
      * `hubz-id-male` (default): `id-id-assistant-1` (main Indonesian male narrator)
      * `hubz-id-male-young`: `id-id-podcaster-1` (28yo Jakarta neutral Indonesian male)
      * `hubz-id-female`: `id-id-storyteller-1` (Indonesian female narrator / dialogue voice)
      * `hubz-id-duet`: native dual-speaker dialogue (`Host:` -> `id-id-assistant-1`, `Wanita:` -> `id-id-storyteller-1`)
      * `hubz-id-cast`: 4-voice cast (`Host`/`Pak Joko`/`Petugas` -> `id-id-assistant-1`, `Aji`/`Pria2` -> `id-id-podcaster-1`, `Wanita`/`Cindy`/`Sari` -> `id-id-storyteller-1`, `Ibu` -> `id-id-tutor-1`)
  - Mastering: natural breaths preserved (`trim_pause_s=0.0`), optional `--pause-after "2:1.2,10:1.8"`,
    `-14 LUFS` loudnorm.
  - Supports Season 2 pillars (`--pillar sejarah|sains`) with zero hardcoded OS paths.
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import io
import json
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
import wave
from pathlib import Path

import os

_SCRIPT_DIR = str(Path(__file__).resolve().parent)
if _SCRIPT_DIR not in sys.path:
    sys.path.insert(0, _SCRIPT_DIR)

try:
    from qc_pixel_scan import lint_script_text
except ImportError:  # pragma: no cover - standalone fallback
    lint_script_text = None  # type: ignore[assignment]

try:
    from _paths import load_env_value
except ImportError:
    def load_env_value(key: str, env_path: Path | None = None) -> str | None:
        if os.environ.get(key):
            return os.environ[key].strip()
        candidates = [env_path] if env_path else [Path.cwd() / ".env", Path(__file__).resolve().parents[4] / ".env"]
        for p in candidates:
            if p and p.exists():
                for raw in p.read_text(encoding="utf-8", errors="ignore").splitlines():
                    ln = raw.strip()
                    if ln.startswith(f"{key}="):
                        return ln.split("=", 1)[1].strip().strip('"').strip("'")
        return None

MODEL_ID = "gemini-3.8-flash-tts"
_KEY_START_IDX = 0
_DEAD_KEYS: set[int] = set()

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
    "longform": (
        "Bacakan narasi simulasi dokumenter panjang berikut dalam bahasa Indonesia lisan baku-natural yang hangat, tenang, "
        "akrab, dan nyaman didengar selama 13 hingga 15 menit (~122-134 WPM). Jaga ritme santai bercerita, jeda napas alami "
        "antar gagasan, dan artikulasi jernih untuk angka, istilah medis, serta nama lembaga riset."
    ),
    "story": (
        "Perankan naskah cerita pendek berbahasa Indonesia lisan (komedi, drama moral, horor, atau misteri harian) secara ekspresif, "
        "alami seperti percakapan nyata antar penghuni kos dan kantor (~130-160 WPM sesuai suasana adegan), ikuti perubahan emosi "
        "secara drastis antara santai, panik, bisikan tegang, dan keheningan mendadak."
    ),
}

PRESETS = {
    "hubz-id-male": {
        "voice": "id-id-assistant-1",
        "style": "calm, warm, natural Indonesian documentary storytelling narrator, steady relaxed pace, clear studio voice",
        "atempo": 1.0,
        "trim_pause_s": 0.0,
    },
    "hubz-id-male-young": {
        "voice": "id-id-podcaster-1",
        "style": "calm, warm, natural Indonesian documentary storytelling narrator, steady relaxed pace, clear studio voice",
        "atempo": 1.0,
        "trim_pause_s": 0.0,
    },
    "hubz-id-female": {
        "voice": "id-id-storyteller-1",
        "style": "calm, warm, natural Indonesian documentary storytelling narrator, steady relaxed pace, clear studio voice",
        "atempo": 1.0,
        "trim_pause_s": 0.0,
    },
    "hubz-id-duet": {
        "voice": "id-id-assistant-1",
        "female_voice": "id-id-storyteller-1",
        "style": "calm, warm, natural Indonesian documentary storytelling narrator, steady relaxed pace, clear studio voice",
        "atempo": 1.0,
        "trim_pause_s": 0.0,
    },
    "hubz-id-cast": {
        "voice": "id-id-assistant-1",
        "speaker_voices": {
            "host": "id-id-assistant-1",
            "pak joko": "id-id-assistant-1",
            "petugas": "id-id-assistant-1",
            "aji": "id-id-podcaster-1",
            "pria2": "id-id-podcaster-1",
            "wanita": "id-id-storyteller-1",
            "cindy": "id-id-storyteller-1",
            "sari": "id-id-storyteller-1",
            "ibu": "id-id-tutor-1",
        },
        "style": "calm, warm, natural Indonesian documentary storytelling narrator, steady relaxed pace, clear studio voice",
        "atempo": 1.0,
        "trim_pause_s": 0.0,
    },
    "hubz-id-story": {
        "voice": "id-id-assistant-1",
        "speaker_voices": {
            "host": "id-id-assistant-1",
            "pak joko": "id-id-assistant-1",
            "petugas": "id-id-assistant-1",
            "aji": "id-id-podcaster-1",
            "pria2": "id-id-podcaster-1",
            "wanita": "id-id-storyteller-1",
            "cindy": "id-id-storyteller-1",
            "sari": "id-id-storyteller-1",
            "ibu": "id-id-tutor-1",
        },
        "style": "clear studio Indonesian voice acting, natural conversational rhythm",
        "atempo": 1.0,
        "trim_pause_s": 0.0,
    },
    "charon-cinema": {"voice": "Charon", "style": "warm cinematic Indonesian documentary narrator, steady calm pace", "atempo": 1.02, "trim_pause_s": 0.0},
    "charon-snappy": {"voice": "Charon", "style": "clear energetic Indonesian narrator", "atempo": 1.12, "trim_pause_s": 0.35},
    "enceladus-warm": {"voice": "Enceladus", "style": "calm warm gentle Indonesian storytelling narrator, steady relaxed pace", "atempo": 1.0, "trim_pause_s": 0.0},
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
    key_names = ["GEMINI_API_KEY"] + [f"GEMINI_API_KEY_{i}" for i in range(1, 11)]
    for name in key_names:
        val = load_env_value(name, env_path=env_file)
        if val and val not in seen:
            seen.add(val)
            pool.append((name, val))
    return pool


def _wav_bytes_to_pcm24k(audio_bytes: bytes) -> bytes:
    """Extract raw 16-bit mono 24kHz PCM from a WAV payload (or pass through raw PCM)."""
    if audio_bytes[:4] == b"RIFF":
        with wave.open(io.BytesIO(audio_bytes), "rb") as wf:
            return wf.readframes(wf.getnframes())
    return audio_bytes


INLINE_CUE_RE = re.compile(r"^\[([^\]]+)\]\s*(.+)$")


def _parse_inline_cue(text: str) -> tuple[str, str]:
    """Split optional leading '[delivery cue] spoken text' from a script line."""
    m = INLINE_CUE_RE.match(text.strip())
    if m:
        return m.group(1).strip(), m.group(2).strip()
    return "", text.strip()


def call_gemini_tts(
    api_keys: list[tuple[str, str]],
    prompt: str,
    voice_name: str,
    retries: int = 4,
    style: str = "",
    female_voice: str | None = None,
    speaker_voices: dict[str, str] | None = None,
    director_note: str = "",
    turn_cache_dir: Path | None = None,
    cache_prefix: str = "",
) -> bytes:
    global _KEY_START_IDX
    if MODEL_ID.startswith("gemini-3.8"):
        if female_voice or speaker_voices:
            # Synthesize each speaker turn via single-speaker Interactions API so extended
            # locale voices (e.g. id-id-assistant-1, id-id-podcaster-1, id-id-storyteller-1,
            # id-id-tutor-1) keep 100% locked timbre without multi-speaker fallback.
            turns: list[tuple[str, str, list[str]]] = []
            for raw_ln in prompt.splitlines():
                ln = raw_ln.strip()
                if not ln:
                    continue
                m = re.match(r"^(Wanita|Cindy|Sari|Ibu|Host|Aji|Pak\s+Joko|Pria2|Petugas)\s*:\s*(.+)$", ln, flags=re.IGNORECASE)
                if m:
                    spk_key = " ".join(m.group(1).lower().split())
                    if speaker_voices:
                        spk_voice = speaker_voices.get(spk_key, voice_name)
                    else:
                        spk_voice = female_voice if spk_key in ("wanita", "cindy", "sari", "ibu") else voice_name  # type: ignore[assignment]
                    txt = m.group(2).strip()
                else:
                    spk_voice, txt = voice_name, ln
                cue, txt = _parse_inline_cue(txt)
                if turns and turns[-1][0] == spk_voice and turns[-1][1] == cue:
                    turns[-1][2].append(txt)
                else:
                    turns.append((spk_voice, cue, [txt]))
            turn_pcms: list[bytes] = []
            clean_dir = director_note.strip()
            if turn_cache_dir is not None:
                turn_cache_dir.mkdir(parents=True, exist_ok=True)
            for ti, (spk_voice, cue, txts) in enumerate(turns):
                if cue:
                    parts = [cue]
                    if clean_dir:
                        parts.append(clean_dir)
                    parts.append("natural Indonesian spoken voice acting, clear studio audio")
                    turn_style = ", ".join(parts)
                elif (female_voice and spk_voice == female_voice) or spk_voice == "id-id-storyteller-1":
                    turn_style = f"{style}, slightly higher warm conversational pitch, lively clear Indonesian dialogue delivery"
                elif spk_voice == "id-id-tutor-1":
                    turn_style = f"{style}, warm gentle maternal Indonesian dialogue delivery"
                elif spk_voice == "id-id-podcaster-1":
                    turn_style = (
                        f"{style}, expressive energetic young Jakarta Indonesian male, lively conversational banter, "
                        "dynamic natural pitch shifts, clear studio delivery"
                    )
                else:
                    turn_style = style

                cached_hit = False
                cache_file: Path | None = None
                if turn_cache_dir is not None:
                    key_hash = hashlib.sha1(f"{spk_voice}|{turn_style}|{' '.join(txts)}".encode("utf-8")).hexdigest()[:10]
                    cache_file = turn_cache_dir / f"{cache_prefix}t{ti:03d}_{key_hash}.pcm"
                if cache_file is not None and cache_file.exists() and cache_file.stat().st_size > 0:
                    print(f"  [cache {ti + 1}/{len(turns)}] {cache_file.name}", flush=True)
                    turn_pcms.append(cache_file.read_bytes())
                    cached_hit = True
                else:
                    pcm = call_gemini_tts(
                        api_keys,
                        " ".join(txts),
                        spk_voice,
                        retries=retries,
                        style=turn_style,
                        female_voice=None,
                        speaker_voices=None,
                        director_note="",
                    )
                    if cache_file is not None:
                        tmp_cache = cache_file.with_suffix(".tmp")
                        tmp_cache.write_bytes(pcm)
                        tmp_cache.replace(cache_file)
                        print(f"  [tts   {ti + 1}/{len(turns)}] {cache_file.name} ({len(pcm)} B)", flush=True)
                    turn_pcms.append(pcm)
                if ti < len(turns) - 1:
                    turn_pcms.append(b"\x00\x00" * int(24000 * 0.35))
                    if not cached_hit:
                        time.sleep(0.5)
            return b"".join(turn_pcms)

        # Strip dialogue speaker prefixes (e.g. "Aji:", "Pak Joko:", "Host:") and inline [cue] tags
        # in single-speaker mode so Gemini 3.8 TTS never reads annotations aloud.
        spk_strip_re = re.compile(
            r"^(?:Wanita|Cindy|Sari|Ibu|Host|Aji|Pak\s+Joko|Pria2|Petugas|Kakek|Kenji|[A-Z][A-Za-z]{1,14}(?:\s+[A-Z][A-Za-z]{1,14})?)\s*:\s*"
        )
        clean_lines = [spk_strip_re.sub("", ln.strip()) for ln in prompt.splitlines() if ln.strip()]
        clean_prompt = "\n".join(_parse_inline_cue(ln)[1] for ln in clean_lines)
        ann = {"type": "speech_metadata"}
        if style:
            ann["style"] = style
        content_items = [{"type": "text", "text": clean_prompt, "annotations": [ann]}]
        speech_cfg: dict | list = [{"voice": voice_name}]

        payload = {
            "model": MODEL_ID,
            "input": [{"type": "user_input", "content": content_items}],
            "response_format": {"type": "audio"},
            "generation_config": {"speech_config": speech_cfg},
        }
        body = json.dumps(payload).encode("utf-8")
        last_err: Exception | None = None
        for sweep in range(3):
            rpm_hits = 0
            for offset in range(len(api_keys)):
                ki = (_KEY_START_IDX + offset) % len(api_keys)
                if ki in _DEAD_KEYS:
                    continue
                key_name, api_key = api_keys[ki]
                url = "https://generativelanguage.googleapis.com/v1beta/interactions"
                for attempt in range(1, retries + 1):
                    req = urllib.request.Request(
                        url,
                        data=body,
                        headers={"x-goog-api-key": api_key, "Content-Type": "application/json"},
                        method="POST",
                    )
                    try:
                        with urllib.request.urlopen(req, timeout=120) as resp:
                            data = json.loads(resp.read().decode("utf-8"))
                        for st in data.get("steps", []):
                            if st.get("type") == "model_output":
                                for c in st.get("content", []):
                                    if c.get("type") == "audio" and c.get("data"):
                                        _KEY_START_IDX = ki
                                        return _wav_bytes_to_pcm24k(base64.b64decode(c["data"]))
                        raise RuntimeError(f"Empty audio payload from Gemini 3.8 Interactions TTS ({key_name}): {str(data)[:300]}")
                    except urllib.error.HTTPError as e:
                        err_text = e.read().decode("utf-8", errors="ignore")[:400]
                        last_err = RuntimeError(f"Gemini TTS HTTP {e.code} ({key_name}): {err_text}")
                        if e.code in (400, 403):
                            _DEAD_KEYS.add(ki)
                            print(f"  [{e.code}] {key_name} disabled ({err_text[:120]}); skipping...", flush=True)
                            break
                        if e.code == 429:
                            is_daily = "per day" in err_text.lower() or "per_day" in err_text.lower()
                            if is_daily:
                                _DEAD_KEYS.add(ki)
                                print(f"  [429-RPD] {key_name} daily quota exhausted; rotating...", flush=True)
                            else:
                                rpm_hits += 1
                                print(f"  [429-RPM] {key_name} rate limit; rotating...", flush=True)
                            break
                        if e.code in (500, 502, 503, 504):
                            if attempt < retries:
                                time.sleep(min(12.0, 2.5 * attempt))
                                continue
                            print(f"  [{e.code}] {key_name} temporarily unavailable; trying next key...", flush=True)
                            break
                        raise last_err from None
                    except Exception as e:
                        last_err = e
                        if attempt < retries:
                            time.sleep(3.0 * attempt)
                            continue
                        raise
            if rpm_hits > 0 and sweep < 2 and len(_DEAD_KEYS) < len(api_keys):
                wait_s = 25.0
                print(f"  [RPM cooldown] sleeping {wait_s:.0f}s before retrying active keys...", flush=True)
                time.sleep(wait_s)
                continue
            break
        if last_err is None:
            raise RuntimeError("No usable Gemini API keys left in .env pool.")
        raise last_err

    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voice_name}}},
        },
    }
    body = json.dumps(payload).encode("utf-8")
    last_err = None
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
                        return _wav_bytes_to_pcm24k(base64.b64decode(inline["data"]))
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
    filters.append("highpass=f=65")
    filters.append("loudnorm=I=-14:TP=-1.5:LRA=9")
    out_mp3.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", str(raw_wav), "-af", ",".join(filters), "-ar", "48000", "-ac", "1", "-b:a", "192k", str(out_mp3)],
        check=True,
    )


def main() -> int:
    ap = argparse.ArgumentParser(description="Generate Hubz Story v6 Indonesian VO via Gemini 3.8 Flash TTS")
    ap.add_argument("--script", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--pillar", choices=sorted(PILLAR_TONE.keys()), default="sejarah")
    ap.add_argument("--preset", choices=sorted(PRESETS.keys()), default="hubz-id-male")
    ap.add_argument("--director-note", type=str, default="")
    ap.add_argument("--chunk-lines", type=int, default=0, help="0 = single continuous 1-take request (prevents speaker timbre drift across chunks)")
    ap.add_argument("--chunk-pause", type=float, default=0.55)
    ap.add_argument("--pause-after", type=str, default="", help="1-based 'line:sec,line:sec' (e.g. '2:1.2,10:1.8')")
    ap.add_argument("--atempo", type=float, default=None)
    ap.add_argument("--env-file", type=Path, default=None)
    ap.add_argument("--tone", choices=["casual", "solemn"], default="casual", help="Register check mode for Gate 1 preflight")
    ap.add_argument("--skip-gate1", action="store_true", help="Bypass pre-TTS Gate 1 script lint (debug only)")
    ap.add_argument("--turn-cache-dir", type=Path, default=None, help="Cache directory per TTS turn for quota-safe resume")
    ap.add_argument("--keep-raw", action="store_true")
    args = ap.parse_args()

    if not args.script.exists():
        print(f"ERROR: Script file not found: {args.script}", file=sys.stderr)
        return 1

    script_raw = args.script.read_text(encoding="utf-8")
    if not args.skip_gate1 and lint_script_text is not None:
        gate_errors = lint_script_text(script_raw, tone=args.tone)
        if gate_errors:
            print(f"TTS_PREFLIGHT_BLOCKED script={args.script} errors={gate_errors}", file=sys.stderr)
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

    lines = [ln.strip() for ln in script_raw.splitlines() if ln.strip()]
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
        print(f"[VO {ci}/{len(chunks_with_pause)}] Generating {len(ch.split())} words ({cfg['voice']}/{MODEL_ID})...", flush=True)
        # Gemini 3.8 TTS reads contents literally and uses speech_metadata.style; 2.5/3.1 accept style prefix
        tts_input = ch if MODEL_ID.startswith("gemini-3.8") else f"{direction}:\n\n{ch}"
        style_str = cfg.get("style", "")
        if args.director_note.strip():
            style_str = f"{style_str}, {args.director_note.strip()}".strip(", ")
        pcm_parts.append(
            call_gemini_tts(
                api_keys,
                tts_input,
                cfg["voice"],
                style=style_str,
                female_voice=cfg.get("female_voice"),
                speaker_voices=cfg.get("speaker_voices"),
                director_note=args.director_note.strip(),
                turn_cache_dir=args.turn_cache_dir,
                cache_prefix=f"c{ci:02d}_",
            )
        )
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
