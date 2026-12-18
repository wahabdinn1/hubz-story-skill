#!/usr/bin/env python3
"""Hubz Story v6.3 Generic Whisper large-v3-turbo VO Aligner & Waveform-Aware Pacing Trimmer.

Pads raw Charon narration with 0.6s silence on both sides, transcribes with Whisper
(`large-v3-turbo`, Indonesian word timestamps), aligns verbatim back to `script.txt` via
`difflib.SequenceMatcher`, performs dual onset/offset RMS waveform boundary detection,
applies adaptive `atempo` + v6.3 Single Source of Truth pauses (`0.32s` routine, `0.48s`
question, `0.70s` hook, `1.05s` Hush Silence), and exports:
  - `audio/narration.mp3` + `remotion/public/audio/narration.mp3`
  - `remotion/src/word_pop.json`
  - `remotion/src/beats.json`
  - `out/subtitles_id.srt`

Usage:
  python scripts/align_vo.py --ep-dir projects/season-2/<ep> --hook-line 2 --question-lines 4,13 --hush-line 9
"""
from __future__ import annotations

import argparse
import json
import math
import re
import shutil
import subprocess
import tempfile
import wave
from array import array
from difflib import SequenceMatcher
from pathlib import Path


def read_mono_pcm16(wav_path: Path) -> tuple[list[float], int]:
    """Read 16-bit mono PCM WAV via Python stdlib (zero external soundfile/numpy requirement)."""
    with wave.open(str(wav_path), "rb") as wf:
        sr = wf.getframerate()
        raw = wf.readframes(wf.getnframes())
    samples = array("h")
    samples.frombytes(raw)
    return [s / 32768.0 for s in samples], sr


PAD_SEC = 0.6


def norm(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", s.lower())


def fmt_srt(sec: float) -> str:
    ms = int(round(sec * 1000))
    hh, rem = divmod(ms, 3600000)
    mm, rem = divmod(rem, 60000)
    ss, ms = divmod(rem, 1000)
    return f"{hh:02d}:{mm:02d}:{ss:02d},{ms:03d}"


def parse_int_csv(val: str) -> set[int]:
    return {int(x.strip()) for x in val.split(",") if x.strip()}


def parse_drop_ranges(val: str) -> list[tuple[float, float]]:
    out: list[tuple[float, float]] = []
    for part in val.split(","):
        part = part.strip()
        if not part:
            continue
        lo, hi = part.split("-", 1)
        out.append((float(lo), float(hi)))
    return out


def main() -> int:
    ap = argparse.ArgumentParser(description="Hubz Story v6.3 Whisper VO Aligner & Waveform Pacing Trimmer")
    ap.add_argument("--ep-dir", type=Path, required=True, help="Episode directory containing script.txt & audio/narration_raw.mp3")
    ap.add_argument("--raw-audio", type=Path, default=None, help="Optional override path to raw narration audio")
    ap.add_argument("--script", type=Path, default=None, help="Optional override path to script.txt")
    ap.add_argument("--model", default="large-v3-turbo", help="Whisper model name (default: large-v3-turbo)")
    ap.add_argument("--target-wpm", type=float, default=133.0, help="Target overall WPM (v6.3 sweet-spot: 130-136)")
    ap.add_argument("--max-dur", type=float, default=118.0, help="Target max duration in seconds (default: 118.0)")
    ap.add_argument("--hook-line", type=int, default=2, help="1-based line number receiving 0.70s hook breath")
    ap.add_argument("--question-lines", default="", help="Comma-separated 1-based line numbers receiving 0.48s question pause")
    ap.add_argument("--hush-line", type=int, default=9, help="1-based line number receiving 1.05s Hush Silence")
    ap.add_argument("--drop-ranges", default="", help="Optional comma-separated raw-audio sec ranges to drop (e.g. '56.5-63.2')")
    ap.add_argument("--reuse-whisper", action="store_true", help="Reuse cached audio/_whisper_raw.json if present")
    args = ap.parse_args()

    ep = args.ep_dir.resolve()
    audio_dir = ep / "audio"
    rem_src = ep / "remotion" / "src"
    rem_aud = ep / "remotion" / "public" / "audio"
    out_dir = ep / "out"
    raw_mp3 = (args.raw_audio or (audio_dir / "narration_raw.mp3")).resolve()
    script_path = (args.script or (ep / "script.txt")).resolve()
    out_mp3 = audio_dir / "narration.mp3"

    if not raw_mp3.exists():
        raise SystemExit(f"Raw narration audio not found: {raw_mp3}")
    if not script_path.exists():
        raise SystemExit(f"Script file not found: {script_path}")

    q_lines = parse_int_csv(args.question_lines)
    drop_ranges = parse_drop_ranges(args.drop_ranges)

    raw_json = audio_dir / "_whisper_raw.json"
    if args.reuse_whisper and raw_json.exists():
        print(f"[1/4] Reusing cached {raw_json.name}...", flush=True)
        res = json.loads(raw_json.read_text(encoding="utf-8"))
    else:
        import whisper

        with tempfile.TemporaryDirectory() as td:
            padded_wav = Path(td) / "padded.wav"
            pad_ms = int(round(PAD_SEC * 1000))
            subprocess.run(
                [
                    "ffmpeg", "-y", "-v", "error", "-i", str(raw_mp3),
                    "-af", f"adelay={pad_ms}|{pad_ms},apad=pad_dur={PAD_SEC}",
                    "-ar", "16000", "-ac", "1", str(padded_wav),
                ],
                check=True,
            )
            print(f"[1/4] Transcribing 0.6s-padded VO with Whisper {args.model}...", flush=True)
            model = whisper.load_model(args.model)
            res = model.transcribe(str(padded_wav), language="id", word_timestamps=True, verbose=False)
        raw_json.write_text(json.dumps(res, ensure_ascii=False, indent=2), encoding="utf-8")

    # Decode raw audio for dual onset/offset RMS boundary detection (stdlib wave, zero extra deps)
    with tempfile.TemporaryDirectory() as td:
        diag_wav = Path(td) / "scan.wav"
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(raw_mp3), "-ac", "1", "-ar", "24000", "-sample_fmt", "s16", str(diag_wav)], check=True)
        y, sr = read_mono_pcm16(diag_wav)
    orig_dur = len(y) / sr

    raw_words: list[dict] = []
    for seg in res.get("segments", []):
        for w in seg.get("words", []):
            ws = max(0.0, float(w["start"]) - PAD_SEC)
            we = min(orig_dur, max(ws + 0.04, float(w["end"]) - PAD_SEC))
            tok = w["word"].strip()
            if not tok:
                continue
            if any(lo <= ws <= hi for lo, hi in drop_ranges):
                continue
            raw_words.append({"word": tok, "start": ws, "end": we})

    speaker_prefix_re = re.compile(r"^(?:Wanita|Cindy|Sari|Ibu|Host|Aji|Pak\s+Joko|Pria2|Petugas|Kakek|Kenji)\s*:\s*", re.I)
    inline_cue_re = re.compile(r"^\[[^\]]+\]\s*")
    script_lines = [
        inline_cue_re.sub("", speaker_prefix_re.sub("", ln.strip())).strip()
        for ln in script_path.read_text(encoding="utf-8").splitlines()
        if ln.strip()
    ]
    script_lines = [ln for ln in script_lines if ln]
    script_entries: list[dict] = []
    for li, ln in enumerate(script_lines, start=1):
        for tok in ln.split():
            script_entries.append({"word": tok, "line": li})

    s_norm = [norm(e["word"]) for e in script_entries]
    a_norm = [norm(e["word"]) for e in raw_words]
    sm = SequenceMatcher(None, s_norm, a_norm)
    print(f"[2/4] Raw Whisper alignment ratio={sm.ratio():.3f} (script={len(script_entries)}, asr={len(raw_words)})", flush=True)

    aligned: list[dict | None] = [None] * len(script_entries)
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == "equal":
            for k in range(i2 - i1):
                aligned[i1 + k] = {
                    "word": script_entries[i1 + k]["word"],
                    "line": script_entries[i1 + k]["line"],
                    "start": raw_words[j1 + k]["start"],
                    "end": raw_words[j1 + k]["end"],
                }
        elif tag == "replace":
            t0 = raw_words[j1]["start"]
            t1 = raw_words[j2 - 1]["end"]
            cnt = i2 - i1
            step = max(0.05, (t1 - t0) / max(1, cnt))
            for k in range(cnt):
                aligned[i1 + k] = {
                    "word": script_entries[i1 + k]["word"],
                    "line": script_entries[i1 + k]["line"],
                    "start": t0 + k * step,
                    "end": t0 + (k + 1) * step,
                }

    for i in range(len(aligned)):
        if aligned[i] is None:
            prev_t = next((aligned[p]["end"] for p in range(i - 1, -1, -1) if aligned[p] is not None), 0.0)
            next_idx = next((n for n in range(i + 1, len(aligned)) if aligned[n] is not None), len(aligned))
            next_t = aligned[next_idx]["start"] if next_idx < len(aligned) else orig_dur - 0.3
            gap_cnt = next_idx - i
            step = max(0.06, (next_t - prev_t) / max(1, gap_cnt))
            for k in range(gap_cnt):
                aligned[i + k] = {
                    "word": script_entries[i + k]["word"],
                    "line": script_entries[i + k]["line"],
                    "start": prev_t + k * step,
                    "end": prev_t + (k + 1) * step,
                }

    raw_wp = [item for item in aligned if item is not None]
    lines_meta = []
    for li, ln in enumerate(script_lines, start=1):
        lw = [w for w in raw_wp if w["line"] == li]
        lines_meta.append({"line": li, "text": ln, "start": lw[0]["start"], "end": lw[-1]["end"]})

    def rms_at(t_sec: float, win_s: float = 0.02) -> float:
        i0 = max(0, int(t_sec * sr))
        i1 = min(len(y), i0 + int(win_s * sr))
        if i1 <= i0:
            return 0.0
        seg = y[i0:i1]
        return math.sqrt(sum(v * v for v in seg) / len(seg))

    def find_voiced_onset(w_start: float, w_end: float) -> float:
        if (w_end - w_start) > 0.30 and rms_at(w_start, 0.04) < 0.014:
            t_scan = w_start
            seen_valley = rms_at(t_scan, 0.03) < 0.010
            while t_scan < w_end - 0.08:
                r = rms_at(t_scan, 0.025)
                if not seen_valley and r < 0.010:
                    seen_valley = True
                elif seen_valley and r > 0.018:
                    return t_scan
                t_scan += 0.01
        elif rms_at(w_start, 0.03) > 0.014 and (w_end - w_start) > 0.35:
            t_scan = w_start
            valley_hits = 0
            while t_scan < w_end - 0.08:
                r = rms_at(t_scan, 0.025)
                if r < 0.010:
                    valley_hits += 1
                elif valley_hits >= 4 and r > 0.018:
                    return t_scan
                t_scan += 0.01
        return w_start

    true_onsets: list[float] = []
    for b in lines_meta:
        lw = [w for w in raw_wp if w["line"] == b["line"]]
        onset = find_voiced_onset(lw[0]["start"], lw[0]["end"])
        if onset > lw[0]["start"] + 0.05:
            lw[0]["start"] = onset
            b["start"] = onset
        true_onsets.append(onset)

    def find_true_end(e_whisper: float, next_onset: float, is_last: bool = False) -> float:
        win = int(0.02 * sr)
        hop = int(0.01 * sr)
        hi = min(orig_dur, e_whisper + 0.55) if is_last else min(orig_dur, e_whisper + 0.35, next_onset - 0.12)
        last_voiced = e_whisper
        pos = int(max(0.0, e_whisper - 0.05) * sr)
        hi_i = int(hi * sr)
        while pos + win <= hi_i:
            seg = y[pos:pos + win]
            rms = math.sqrt(sum(v * v for v in seg) / len(seg))
            if rms > 0.012:
                last_voiced = (pos + win) / sr
            pos += hop
        return min(hi, last_voiced + (0.14 if is_last else 0.085))

    def find_true_start(s_onset: float, prev_end: float, is_first: bool = False) -> float:
        if is_first:
            return max(0.0, s_onset - 0.08)
        return max(max(0.0, prev_end + 0.02), s_onset - 0.055)

    total_lines = len(lines_meta)

    def gap_after(line_no: int) -> float:
        if line_no == args.hook_line:
            return 0.70
        if line_no == args.hush_line:
            return 1.05
        if line_no in q_lines:
            return 0.48
        if line_no == total_lines:
            return 0.55
        return 0.32

    seg_specs = []
    speech_total = 0.0
    for i, b in enumerate(lines_meta):
        ln = b["line"]
        prev_end = seg_specs[-1]["e_trim"] if i > 0 else 0.0
        next_onset = true_onsets[i + 1] if i + 1 < total_lines else orig_dur
        s_trim = find_true_start(true_onsets[i], prev_end, is_first=(i == 0))
        e_trim = find_true_end(b["end"], next_onset, is_last=(i == total_lines - 1))
        if e_trim <= s_trim + 0.15:
            e_trim = min(orig_dur, b["end"] + 0.09)
        speech_total += (e_trim - s_trim)
        seg_specs.append({
            "line": ln,
            "text": b["text"],
            "s_trim": round(s_trim, 4),
            "e_trim": round(e_trim, 4),
            "gap": gap_after(ln),
        })

    LEAD_IN_SEC = 0.14
    SR_OUT = 48000
    total_gaps = LEAD_IN_SEC + sum(sp["gap"] for sp in seg_specs)
    target_dur = min(args.max_dur, len(raw_wp) / args.target_wpm * 60.0)
    target_speech = max(40.0, target_dur - total_gaps)
    raw_ratio = speech_total / target_speech
    atempo = 1.0 if raw_ratio <= 1.035 else min(1.25, raw_ratio)
    print(f"[3/4] Waveform trim: speech={speech_total:.2f}s gaps={total_gaps:.2f}s -> adaptive atempo={atempo:.3f}", flush=True)

    with tempfile.TemporaryDirectory() as td:
        work_wav = Path(td) / "work_48k.wav"
        dec_cmd = ["ffmpeg", "-y", "-v", "error", "-i", str(raw_mp3)]
        if abs(atempo - 1.0) > 1e-4:
            dec_cmd += ["-af", f"atempo={atempo:.5f}"]
        dec_cmd += ["-ar", str(SR_OUT), "-ac", "1", "-sample_fmt", "s16", str(work_wav)]
        subprocess.run(dec_cmd, check=True)

        with wave.open(str(work_wav), "rb") as wf:
            pcm_in = array("h")
            pcm_in.frombytes(wf.readframes(wf.getnframes()))
        n_in = len(pcm_in)
        ratio = (n_in / SR_OUT) / orig_dur

        def _taper_seg(seg: array, n_fi: int, n_fo: int) -> None:
            n_seg = len(seg)
            if n_fi > 0:
                n_fi = min(n_fi, n_seg // 4)
                for k in range(n_fi):
                    seg[k] = int(round(seg[k] * (k / n_fi)))
            if n_fo > 0:
                n_fo = min(n_fo, n_seg // 4)
                start_fo = n_seg - n_fo
                for k in range(n_fo):
                    seg[start_fo + k] = int(round(seg[start_fo + k] * (1.0 - (k + 1) / n_fo)))

        pcm_out = array("h", [0] * int(round(LEAD_IN_SEC * SR_OUT)))
        seg_placements: list[dict] = []
        for idx, sp in enumerate(seg_specs):
            i0 = max(0, min(n_in - 1, int(round(sp["s_trim"] * ratio * SR_OUT))))
            i1 = max(i0 + 1, min(n_in, int(round(sp["e_trim"] * ratio * SR_OUT))))
            seg = array("h", pcm_in[i0:i1])
            fade_in_d = 0.004 if idx == 0 else 0.012
            _taper_seg(seg, int(round(fade_in_d * SR_OUT)), int(round(0.018 * SR_OUT)))
            seg_start_sec = len(pcm_out) / SR_OUT
            pcm_out.extend(seg)
            gap_n = int(round(sp["gap"] * SR_OUT))
            if gap_n > 0:
                pcm_out.extend([0] * gap_n)
            seg_placements.append({
                "sp": sp,
                "start_sec": seg_start_sec,
                "src_start": i0 / SR_OUT,
            })

        assembled_wav = Path(td) / "assembled_48k.wav"
        with wave.open(str(assembled_wav), "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(SR_OUT)
            wf.writeframes(pcm_out.tobytes())

        subprocess.run(
            [
                "ffmpeg", "-y", "-v", "error", "-i", str(assembled_wav),
                "-af", "loudnorm=I=-14:TP=-1.5:LRA=9",
                "-ar", str(SR_OUT), "-ac", "1", "-b:a", "192k", str(out_mp3),
            ],
            check=True,
        )
    rem_aud.mkdir(parents=True, exist_ok=True)
    shutil.copy2(out_mp3, rem_aud / "narration.mp3")

    final_dur = float(
        subprocess.check_output(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(out_mp3)],
            text=True,
        ).strip()
    )

    new_wp = []
    new_lines = []
    prev_start = LEAD_IN_SEC
    for pl in seg_placements:
        sp = pl["sp"]
        ln = sp["line"]
        s_trim, e_trim = sp["s_trim"], sp["e_trim"]
        seg_start_sec = pl["start_sec"]
        src_start = pl["src_start"]
        lw = [w for w in raw_wp if w["line"] == ln]
        w_end_orig = lw[-1]["end"]
        extra_tail = max(0.0, (e_trim - 0.085) - w_end_orig)

        mapped = []
        n_lw = len(lw)
        for wi, w in enumerate(lw):
            ws, we = float(w["start"]), float(w["end"])
            if extra_tail > 0.15 and wi >= max(0, n_lw - 3):
                k_rel = wi - max(0, n_lw - 3)
                span_cnt = n_lw - max(0, n_lw - 3)
                ws += extra_tail * (k_rel / span_cnt)
                we += extra_tail * ((k_rel + 1) / span_cnt)
            ns = seg_start_sec + max(0.0, ws * ratio - src_start)
            ne = seg_start_sec + max(0.04, we * ratio - src_start)
            ns = round(max(prev_start + (0.01 if new_wp else 0.0), ns), 3)
            ne = round(max(ns + 0.04, ne), 3)
            prev_start = ns
            entry = {"word": w["word"], "start": ns, "end": ne, "line": ln}
            new_wp.append(entry)
            mapped.append(entry)
        new_lines.append({"line": ln, "text": sp["text"], "start": mapped[0]["start"], "end": mapped[-1]["end"]})

    rem_src.mkdir(parents=True, exist_ok=True)
    (rem_src / "word_pop.json").write_text(json.dumps(new_wp, ensure_ascii=False, indent=2), encoding="utf-8")
    beats_obj = {
        "durationSec": round(final_dur, 3),
        "fps": 30,
        "totalFrames": int(round(final_dur * 30)),
        "lines": new_lines,
    }
    (rem_src / "beats.json").write_text(json.dumps(beats_obj, ensure_ascii=False, indent=2), encoding="utf-8")

    out_dir.mkdir(parents=True, exist_ok=True)
    srt_blocks = [f"{i}\n{fmt_srt(b['start'])} --> {fmt_srt(b['end'])}\n{b['text']}\n" for i, b in enumerate(new_lines, start=1)]
    (out_dir / "subtitles_id.srt").write_text("\n".join(srt_blocks), encoding="utf-8")

    wpm = len(new_wp) / final_dur * 60.0
    print(f"[4/4] ALIGN_VO_OK words={len(new_wp)} dur={final_dur:.2f}s frames={beats_obj['totalFrames']} wpm={wpm:.1f}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
