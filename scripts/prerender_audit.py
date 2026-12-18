#!/usr/bin/env python3
"""Pre-render audio & VO boundary audit for Hubz Story episodes.

Checks:
  1. Split-syllable stutter fragments at every line start in audio/narration.mp3
     (flags <= 0.14s voiced fragment followed by >= 80ms silence then speech;
      natural comma pauses after full words >= 0.15s are allowed).
  2. BGM 4-second RMS floor consistency in audio/music.wav (excluding first/last 2s).
  3. Dead-air slots (< -32 dBFS for >= 1.0s consecutive) in audio/final_mix.wav.
  4. VO-vs-Mix 50ms RMS envelope integrity in audio/final_mix.wav (flags missing/drowned
     VO when vo_env_corr < 0.45 or unducked BGM dominance when music_env_corr > 0.70).

Usage:
  python scripts/prerender_audit.py --ep-dir projects/season-2/s2-08-lampu-pesawat-dimatikan-malam
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from win_encoding import ensure_utf8_output

ensure_utf8_output()


def read_wav_mono(path: Path) -> tuple[np.ndarray, int]:
    """Read a PCM16 WAV file as normalized mono float32 samples and sample rate."""
    with wave.open(str(path), "rb") as wf:
        sr = wf.getframerate()
        ch = wf.getnchannels()
        n = wf.getnframes()
        arr = np.frombuffer(wf.readframes(n), dtype=np.int16).astype(np.float32) / 32768.0
    if ch > 1:
        arr = arr.reshape(-1, ch).mean(axis=1)
    return arr, sr


def decode_ffmpeg_mono(path: Path, sr: int = 16000) -> np.ndarray:
    """Decode compressed audio via ffmpeg into normalized mono float32 samples."""
    cmd = ["ffmpeg", "-v", "error", "-i", str(path), "-ar", str(sr), "-ac", "1", "-f", "s16le", "-"]
    raw = subprocess.check_output(cmd)
    return np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0


def rms_db(seg: np.ndarray) -> float:
    return float(20.0 * np.log10(float(np.sqrt(np.mean(seg * seg))) + 1e-9))


def check_stutter(narration_path: Path, beats: dict) -> list[str]:
    """Detect stray <=0.14s tail fragments isolated before >=80ms silence at line starts."""
    sr = 16000
    pcm = decode_ffmpeg_mono(narration_path, sr=sr)
    bin_n = int(0.02 * sr)
    win_n = int(0.65 * sr)
    errors: list[str] = []

    for b in beats.get("lines", []):
        words = str(b.get("text", "")).split()
        first_has_punct = bool(words and words[0].endswith((",", ".", "!", "?", ":")))
        i0 = max(0, int(float(b["start"]) * sr))
        i1 = min(len(pcm), i0 + win_n)
        vals = [rms_db(pcm[p : p + bin_n]) for p in range(i0, max(i0, i1 - bin_n + 1), bin_n)]
        # State machine: 0=wait onset, 1=initial voiced burst, 2=silence valley, 3=resumed speech
        st, burst_bins, sil_bins, min_sil_db = 0, 0, 0, 0.0
        flagged = False
        max_burst_bins = 7 if first_has_punct else 12
        for db in vals:
            if st == 0:
                if db > -30.0:
                    st = 1
                    burst_bins = 1
            elif st == 1:
                if db > -42.0:
                    burst_bins += 1
                elif db < -48.0:
                    st = 2
                    sil_bins = 1
                    min_sil_db = db
            elif st == 2:
                if db < -48.0:
                    sil_bins += 1
                    if db < min_sil_db:
                        min_sil_db = db
                elif db > -30.0:
                    # Distinguish true inter-line digital silence (< -82 dBFS) or >=220ms freezes from 100-180ms spoken plosives (-62..-75 dBFS).
                    is_interline_or_freeze = (min_sil_db < -82.0 and sil_bins >= 4) or sil_bins >= 11
                    if is_interline_or_freeze and burst_bins <= max_burst_bins:
                        flagged = True
                    break
        if flagged:
            t_s = float(b["start"])
            errors.append(
                f"Line {b['line']} ({t_s:.2f}s) possible clipped-syllable stutter "
                f"(burst={burst_bins * 20}ms, gap={sil_bins * 20}ms): {b['text'][:50]!r}"
            )
    return errors


def check_music_floor(music_path: Path) -> tuple[list[str], list[str]]:
    """Audit 4-second BGM RMS blocks (excluding first/last 2s) for mid-track drops."""
    arr, sr = read_wav_mono(music_path)
    dur = len(arr) / sr
    step = 4 * sr
    start = min(len(arr), 2 * sr)
    end = max(start, len(arr) - 2 * sr)

    blocks: list[tuple[int, float]] = []
    pos = start
    while pos + step <= end:
        blocks.append((int(round(pos / sr)), rms_db(arr[pos : pos + step])))
        pos += step

    warnings: list[str] = []
    errors: list[str] = []
    if len(blocks) < 2:
        print(f"MUSIC_FLOOR blocks={len(blocks)} (too short to audit spread)")
        return warnings, errors

    vals = [v for _, v in blocks]
    med = float(np.median(vals))
    spread = max(vals) - min(vals)
    profile = ", ".join(f"{t//60}:{t%60:02d}={v:.1f}" for t, v in blocks)
    print(f"MUSIC_FLOOR_4S median={med:.1f}dBFS spread={spread:.1f}dB [{profile}]")

    # Catch steep mid-track cliffs while tolerating gentle Act-1 intros
    if spread > 4.0:
        late_vals = vals[len(vals) // 3 :]
        late_med = float(np.median(late_vals))
        late_spread = max(late_vals) - min(late_vals)
        if late_spread > 4.0 or any(v < late_med - 3.0 for v in late_vals):
            bad = [(t, round(v, 1)) for t, v in blocks[len(blocks) // 3 :] if v < late_med - 3.0]
            errors.append(
                f"BGM drops >3dB below steady-state median {late_med:.1f} dBFS "
                f"(late_spread={late_spread:.1f}dB, bad={bad})"
            )
        else:
            warnings.append(
                f"Intro-to-body spread={spread:.1f}dB > 4dB (post-intro steady_spread={late_spread:.1f}dB OK)"
            )
    return warnings, errors


def check_dead_air(mix_path: Path) -> tuple[list[str], list[str]]:
    """Scan final_mix.wav in 0.5s windows for dead-air holes < -32 dBFS."""
    arr, sr = read_wav_mono(mix_path)
    win = int(0.5 * sr)
    n_slots = max(0, (len(arr) - win) // win)  # exclude final 0.5s tail fade
    low_slots: list[tuple[float, float]] = []
    consec = 0
    max_consec = 0

    for k in range(n_slots):
        db = rms_db(arr[k * win : (k + 1) * win])
        if db < -32.0:
            low_slots.append((round(k * 0.5, 1), round(db, 1)))
            consec += 1
            max_consec = max(max_consec, consec)
        else:
            consec = 0

    warnings: list[str] = []
    errors: list[str] = []
    if low_slots:
        warnings.append(f"Quiet 0.5s mix slots (< -32 dBFS): {low_slots}")
    if max_consec >= 2:
        errors.append(f"Consecutive dead-air slots >= {max_consec * 0.5:.1f}s (< -32 dBFS): {low_slots}")
    return warnings, errors


def _env_50ms(arr: np.ndarray, win: int = 800) -> np.ndarray:
    """Compute 50ms (800 samples @ 16 kHz) RMS amplitude envelope."""
    n = (len(arr) // win) * win
    if n < win:
        return np.zeros(0, dtype=np.float32)
    return np.sqrt(np.mean(arr[:n].reshape(-1, win) ** 2, axis=1))


def _max_lag_corr(a: np.ndarray, b: np.ndarray, max_lag: int = 5) -> float:
    """Max normalized Pearson correlation across small lags (+/- 0.25s @ 50ms steps)."""
    best = -1.0
    for lag in range(-max_lag, max_lag + 1):
        a_s = a[max(0, lag) :]
        b_s = b[max(0, -lag) :]
        m = min(len(a_s), len(b_s))
        if m < 20:
            continue
        aa = a_s[:m] - float(np.mean(a_s[:m]))
        bb = b_s[:m] - float(np.mean(b_s[:m]))
        denom = float(np.sqrt(np.dot(aa, aa) * np.dot(bb, bb)))
        c = float(np.dot(aa, bb) / denom) if denom > 1e-9 else 0.0
        if c > best:
            best = c
    return 0.0 if best < -0.9 else best


def check_mix_vo_integrity(
    narration_path: Path, music_path: Path | None, mix_path: Path
) -> tuple[list[str], list[str]]:
    """Verify VO is present/dominant in final_mix.wav and BGM is cleanly ducked."""
    sr = 16000
    vo_env = _env_50ms(decode_ffmpeg_mono(narration_path, sr=sr))
    mix_env = _env_50ms(decode_ffmpeg_mono(mix_path, sr=sr))
    vo_c = _max_lag_corr(vo_env, mix_env)

    mus_c: float | None = None
    if music_path is not None and music_path.exists():
        mus_env = _env_50ms(decode_ffmpeg_mono(music_path, sr=sr))
        mus_c = _max_lag_corr(mus_env, mix_env)

    mus_disp = f"{mus_c:.3f}" if mus_c is not None else "n/a"
    print(f"MIX_INTEGRITY vo_env_corr={vo_c:.3f} music_env_corr={mus_disp}")

    warnings: list[str] = []
    errors: list[str] = []
    if vo_c < 0.45:
        errors.append(
            f"VO missing, stale, or drowned in final_mix.wav "
            f"(vo_env_corr={vo_c:.3f} < 0.45; rebuild mix via scripts/addmusic.py with sidechain asplit)"
        )
    if mus_c is not None and mus_c > 0.70:
        errors.append(
            f"BGM dominates final_mix.wav (music_env_corr={mus_c:.3f} > 0.70; music not ducked or volume too high)"
        )
    return warnings, errors


def main() -> int:
    ap = argparse.ArgumentParser(description="Hubz Story pre-render audio & boundary audit")
    ap.add_argument("--ep-dir", type=Path, required=True, help="Episode directory path")
    args = ap.parse_args()

    ep = args.ep_dir.resolve()
    beats_path = ep / "remotion" / "src" / "beats.json"
    narration_path = ep / "audio" / "narration.mp3"
    music_path = ep / "audio" / "music.wav"
    mix_path = ep / "audio" / "final_mix.wav"

    if not beats_path.exists() or not narration_path.exists():
        raise SystemExit(f"Missing required files: {beats_path} or {narration_path}")

    beats = json.loads(beats_path.read_text(encoding="utf-8"))
    errors: list[str] = []
    warnings: list[str] = []

    stutters = check_stutter(narration_path, beats)
    errors.extend(stutters)
    print(f"STUTTER_CHECK lines={len(beats.get('lines', []))} flagged={len(stutters)}")

    if music_path.exists():
        w, e = check_music_floor(music_path)
        warnings.extend(w)
        errors.extend(e)

    if mix_path.exists():
        w, e = check_dead_air(mix_path)
        warnings.extend(w)
        errors.extend(e)
        w2, e2 = check_mix_vo_integrity(narration_path, music_path if music_path.exists() else None, mix_path)
        warnings.extend(w2)
        errors.extend(e2)

    for w in warnings:
        print(f"WARN: {w}")
    for e in errors:
        print(f"ERR:  {e}")

    if errors:
        print("PRERENDER_AUDIT_FAIL")
        return 1
    print("PRERENDER_AUDIT_PASS")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
