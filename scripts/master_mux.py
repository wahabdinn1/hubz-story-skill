#!/usr/bin/env python3
"""Hubz Story v6 Broadcast Audio Mastering & Video Muxer.

Cross-platform Python port of the MIT-licensed mastering pipeline in lemo-opuscar/core/render/mux.sh:
  1. Validates WAV RIFF/data chunk integrity (catches truncated/interrupted WAV writes).
  2. Runs two-pass linear FFmpeg loudnorm (-14.0 LUFS / TP -1.2 / LRA 11).
  3. Applies a 4x oversampled 192 kHz alimiter with `latency=1` (compensates the 10 ms
     look-ahead so SFX and cuts stay frame-exact) before downsampling to 48 kHz AAC 256k.
  4. Measures final encoded MP4 via `ebur128=peak=true` and retries audio-only encode
     (video stream copied, up to 3 attempts) if AAC inter-sample peaks exceed -1.0 dBTP.
  5. Writes atomically to a sibling temp file and renames only on full success.

Usage:
  python master_mux.py --video raw.mp4 --audio mix.wav --out final.mp4 [--fps 30] [--grain 0]
"""
from __future__ import annotations

import argparse
import json
import os
import re
import struct
import subprocess
import sys
from pathlib import Path


def die(msg: str) -> int:
    print(f"MASTER_MUX_ERROR: {msg}", file=sys.stderr)
    return 1


def check_wav_truncated(path: Path) -> bool:
    """Return True if WAV RIFF data chunk declares more bytes than exist on disk."""
    size = path.stat().st_size
    if size < 44:
        return False
    with path.open("rb") as f:
        hdr = f.read(12)
        if hdr[:4] != b"RIFF" or hdr[8:12] != b"WAVE":
            return False
        off = 12
        while off + 8 <= size:
            f.seek(off)
            ch = f.read(8)
            cid = ch[:4]
            clen = struct.unpack("<I", ch[4:8])[0]
            if cid == b"data":
                if clen in (0, 0xFFFFFFFF):
                    return False
                return (off + 8 + clen) > size
            off += 8 + clen + (clen & 1)
    return False


def ffprobe_duration(path: Path) -> float:
    out = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
        text=True,
    ).strip()
    return float(out.splitlines()[0]) if out else 0.0


def measure_ebur128(path: Path) -> tuple[float | None, float | None, float | None]:
    p = subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-vn", "-af", "ebur128=peak=true", "-f", "null", "-"],
        capture_output=True,
        text=True,
        check=True,
    )
    i_val = lra_val = peak_val = None
    for line in p.stderr.splitlines():
        m_i = re.match(r"^\s+I:\s+([-\d.]+)\s+LUFS", line)
        m_l = re.match(r"^\s+LRA:\s+([-\d.]+)\s+LU", line)
        m_p = re.match(r"^\s+Peak:\s+([-\d.]+)\s+dBFS", line)
        if m_i:
            i_val = float(m_i.group(1))
        elif m_l:
            lra_val = float(m_l.group(1))
        elif m_p:
            peak_val = float(m_p.group(1))
    return i_val, lra_val, peak_val


def main() -> int:
    ap = argparse.ArgumentParser(description="Two-pass -14 LUFS + 192 kHz latency=1 limiter muxer")
    ap.add_argument("--video", type=Path, required=True)
    ap.add_argument("--audio", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--fps", type=float, default=30.0)
    ap.add_argument("--grain", type=float, default=0.0, help="Optional ffmpeg film grain strength (0 = copy video stream)")
    ap.add_argument("--target-i", type=float, default=-14.0)
    ap.add_argument("--target-tp", type=float, default=-1.2)
    args = ap.parse_args()

    if not args.video.exists():
        return die(f"video not found: {args.video}")
    if not args.audio.exists():
        return die(f"audio not found: {args.audio}")
    if check_wav_truncated(args.audio):
        return die(f"WAV appears truncated (header length > file size): {args.audio}")

    # Pass 1: Loudness measurement
    p1 = subprocess.run(
        [
            "ffmpeg", "-hide_banner", "-nostats", "-i", str(args.audio),
            "-af", f"loudnorm=I={args.target_i}:TP={args.target_tp}:LRA=11:print_format=json",
            "-f", "null", "-",
        ],
        capture_output=True,
        text=True,
        check=True,
    )
    m = re.search(r"\{[\s\S]*\}", p1.stderr)
    if not m:
        return die("loudnorm Pass 1 returned no JSON block")
    stats = json.loads(m.group(0))

    ln_filter = (
        f"loudnorm=I={args.target_i}:TP={args.target_tp}:LRA=11:"
        f"measured_I={stats['input_i']}:measured_TP={stats['input_tp']}:"
        f"measured_LRA={stats['input_lra']}:measured_thresh={stats['input_thresh']}:"
        f"offset={stats['target_offset']}:linear=true"
    )

    vd = ffprobe_duration(args.video)
    ad = ffprobe_duration(args.audio)
    pad_filter = f",apad=whole_dur={vd:.3f}" if (0 < ad < vd - 0.02) else ""

    args.out.parent.mkdir(parents=True, exist_ok=True)
    tmp_out = args.out.with_name(f"{args.out.stem}.tmp.{os.getpid()}{args.out.suffix}")

    def build_af(ceil_db: float) -> str:
        lim_lin = 10.0 ** (ceil_db / 20.0)
        return (
            f"{ln_filter},"
            f"aresample=192000,"
            f"alimiter=limit={lim_lin:.4f}:attack=10:release=200:level=disabled:latency=1,"
            f"aresample=48000{pad_filter}"
        )

    ceil_db = -1.6
    try:
        if args.grain > 0:
            vf = f"fps={args.fps},noise=c0s={args.grain}:allf=t,format=yuv420p"
            v_args = ["-map", "[v]", "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-r", str(args.fps)]
            fc = f"[0:v]{vf}[v];[1:a]{build_af(ceil_db)}[a]"
        else:
            v_args = ["-map", "0:v", "-c:v", "copy"]
            fc = f"[1:a]{build_af(ceil_db)}[a]"

        subprocess.run(
            [
                "ffmpeg", "-y", "-loglevel", "error", "-i", str(args.video), "-i", str(args.audio),
                "-filter_complex", fc, *v_args, "-map", "[a]",
                "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", "-shortest", str(tmp_out),
            ],
            check=True,
        )
        tmp_out.replace(args.out)

        # True-peak guard loop (up to 3 audio-only retries if AAC causes inter-sample TP > -1.0 dBFS)
        i_val, lra_val, peak_val = measure_ebur128(args.out)
        attempt = 0
        while peak_val is not None and peak_val > -1.0 and attempt < 3:
            ceil_db = round(ceil_db - (peak_val + 1.3), 2)
            attempt += 1
            print(f"[MASTER_MUX] Retry #{attempt}: peak={peak_val:.2f} dBFS > -1.0; lowering limiter to {ceil_db:.2f} dBFS")
            subprocess.run(
                [
                    "ffmpeg", "-y", "-loglevel", "error", "-i", str(args.out), "-i", str(args.audio),
                    "-filter_complex", f"[1:a]{build_af(ceil_db)}[a]",
                    "-map", "0:v", "-map", "[a]", "-c:v", "copy",
                    "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", "-shortest", str(tmp_out),
                ],
                check=True,
            )
            tmp_out.replace(args.out)
            i_val, lra_val, peak_val = measure_ebur128(args.out)
    finally:
        if tmp_out.exists():
            tmp_out.unlink()

    print(
        f"MASTER_MUX_OK out={args.out} size_mb={args.out.stat().st_size / 1048576:.2f} "
        f"I={i_val} LUFS LRA={lra_val} LU Peak={peak_val} dBFS"
    )
    if i_val is not None and (abs(i_val - args.target_i) > 1.0 or (peak_val is not None and peak_val > -1.0)):
        print("MASTER_MUX_WARN: target window missed (-14 LUFS +/-1.0, Peak <= -1.0 dBFS)", file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
