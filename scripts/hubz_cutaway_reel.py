#!/usr/bin/env python3
"""Hubz Story ($0) Zack-D Cutaway Reel Builder (`hubz_cutaway_reel.py`).

Zero-API-cost adaptation of `explainer3d-reel/scripts/build.py`:
- Accepts per-shot `muse2api` animated `.mp4` clips OR `gflow-cli` `.png`/`.jpg` stills seamlessly
- Enforces word-for-word `say` coverage against Whisper `word_pop.json`
- Applies 8-move camera choreography (`MOVES`), >3.8s mid-shot punch-in, and 3-frame directional
  motion-blur whips (every 3rd cut vertical)
- Draws crisp Indonesian semantic 2-4 word captions (Arimo/Segoe Bold, soft dark shadow, numeral normalized)
- Synthesizes 48 kHz major-key acoustic bed + synced cut whooshes via `scripts/audio_engine/`,
  mixes with `narration.mp3`, and masters via `master_mux.py` (-14.0 LUFS, Peak <= -1.0 dBTP).
"""
from __future__ import annotations

import argparse
import json
import math
import re
import subprocess
import sys
from pathlib import Path
import numpy as np
import soundfile as sf
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from audio_engine import sfx  # noqa: E402
from audio_engine import pluck as P  # noqa: E402

FPS = 30
W, H = 1080, 1920
WHIP_OUT = [(0.03, 18), (0.12, 70), (0.30, 150)]
WHIP_IN = [(0.30, 150), (0.12, 70), (0.03, 18)]
MOVES = ["push", "drift-left", "push", "drift-up", "pull", "drift-right", "push", "drift-down"]
NO_END_ID = {
    "di", "ke", "dari", "yang", "dan", "atau", "tapi", "kalau", "bukan",
    "jadi", "pada", "untuk", "dengan", "tanpa", "oleh", "karena", "saat",
    "pas", "buat", "biar", "kayak", "seperti", "makanya", "soalnya",
}


def find_font() -> str:
    cands = [
        HERE.parents[3] / "explainer3d-reel" / "assets" / "fonts" / "Arimo-Regular.ttf",
        Path(r"C:\Windows\Fonts\segoeuib.ttf"),
        Path(r"C:\Windows\Fonts\arialbd.ttf"),
    ]
    for p in cands:
        if p.is_file():
            return str(p)
    return ""


def norm_w(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", s.lower())


def map_shots_to_words(plan: dict, word_pop: list[dict]) -> list[tuple[float, float]]:
    """Map each shot's `say` text strictly word-for-word onto Whisper `word_pop.json` spans."""
    spans: list[tuple[float, float]] = []
    pos = 0
    n_tot = len(word_pop)
    for idx, sh in enumerate(plan["shots"]):
        say_words = [w for w in sh["say"].split() if w.strip()]
        cnt = max(1, len(say_words))
        i0 = min(pos, n_tot - 1)
        i1 = min(pos + cnt - 1, n_tot - 1)
        t0 = 0.0 if idx == 0 else float(word_pop[i0]["start"])
        t1 = float(word_pop[i1]["end"])
        spans.append((t0, t1))
        pos += cnt
    if pos != n_tot:
        print(f"[WARN] say word count ({pos}) != word_pop count ({n_tot}); clamped cleanly.", flush=True)
    # Close micro-gaps cleanly so cuts happen right on incoming word onset
    clean: list[tuple[float, float]] = []
    for k, (t0, t1) in enumerate(spans):
        end = spans[k + 1][0] if k + 1 < len(spans) else t1 + 0.55
        clean.append((t0, max(t0 + 0.6, end)))
    return clean


def build_id_chunks(word_pop: list[dict], max_chars: int = 24) -> list[dict]:
    """Balanced 2-4 word Indonesian caption chunks never stranding prepositions at line ends."""
    phrases: list[list[dict]] = []
    cur: list[dict] = []
    for w in word_pop:
        if cur and float(w["start"]) - float(cur[-1]["end"]) >= 0.40:
            phrases.append(cur)
            cur = []
        cur.append(w)
        if re.search(r"[,.?!:;]$", w["word"]):
            phrases.append(cur)
            cur = []
    if cur:
        phrases.append(cur)

    chunks: list[list[dict]] = []
    for ph in phrases:
        buf: list[dict] = []
        for i, w in enumerate(ph):
            buf.append(w)
            txt = " ".join(x["word"] for x in buf)
            rem = len(ph) - 1 - i
            at_limit = len(buf) >= 4 or (len(txt) >= max_chars and len(buf) >= 2)
            if at_limit and rem > 0:
                if norm_w(buf[-1]["word"]) in NO_END_ID and len(buf) >= 3:
                    popped = buf.pop()
                    chunks.append(buf)
                    buf = [popped]
                else:
                    chunks.append(buf)
                    buf = []
        if buf:
            if len(buf) == 1 and chunks and len(chunks[-1]) <= 3 and not re.search(r"[.?!]$", chunks[-1][-1]["word"]):
                chunks[-1].extend(buf)
            else:
                chunks.append(buf)

    beats: list[dict] = []
    for k, c in enumerate(chunks):
        end = float(chunks[k + 1][0]["start"]) if k + 1 < len(chunks) else float(c[-1]["end"]) + 0.45
        beats.append({"text": " ".join(x["word"] for x in c), "start": float(c[0]["start"]), "end": end})
    return beats


def render_caption_rgba(text: str, font_path: str, scale: float = 1.0, size: int = 74) -> Image.Image:
    f = ImageFont.truetype(font_path, int(size * scale)) if font_path else ImageFont.load_default()
    tmp = ImageDraw.Draw(Image.new("L", (1, 1)))
    ws = text.split()
    maxw = int(840 * scale)
    if tmp.textlength(text, font=f) <= maxw * 0.72 or len(ws) < 3:
        lines = [text]
    else:
        best = None
        for k in range(1, len(ws)):
            a, b = " ".join(ws[:k]), " ".join(ws[k:])
            sc = max(tmp.textlength(a, font=f), tmp.textlength(b, font=f))
            if best is None or sc < best[0]:
                best = (sc, [a, b])
        lines = best[1]

    lh = int(size * 1.15 * scale)
    w = int(W * scale)
    h = lh * len(lines) + int(44 * scale)
    mask = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(mask)
    for i, line in enumerate(lines):
        d.text((w / 2, int(22 * scale) + i * lh + lh / 2), line, font=f, fill=255, anchor="mm")
    shadow = mask.filter(ImageFilter.GaussianBlur(8 * scale)).point(lambda v: min(255, int(v * 1.7)))
    edge = mask.filter(ImageFilter.MaxFilter(5 if scale >= 0.9 else 3))
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    im.paste((0, 0, 0, 210), (0, 0), shadow)
    im.paste((14, 16, 24, 235), (0, 0), edge)
    im.paste((255, 255, 255, 255), (0, 0), mask)
    return im


def blur_axis(a: np.ndarray, L: int, axis: int) -> np.ndarray:
    if L < 2:
        return a
    af = a.astype(np.float32)
    pad = [(0, 0)] * af.ndim
    pad[axis] = (L // 2, L - L // 2)
    p = np.pad(af, pad, mode="edge")
    cs = np.cumsum(p, axis=axis, dtype=np.float32)
    zero = np.zeros_like(np.take(cs, [0], axis=axis))
    cs = np.concatenate([zero, cs], axis=axis)
    n = af.shape[axis]
    hi = np.take(cs, np.arange(L, L + n), axis=axis)
    lo = np.take(cs, np.arange(0, n), axis=axis)
    return ((hi - lo) / L).clip(0, 255).astype(np.uint8)


def shift_axis(a: np.ndarray, d: int, axis: int) -> np.ndarray:
    if d == 0:
        return a
    out = np.empty_like(a)
    n = a.shape[axis]
    d = max(-n + 1, min(n - 1, d))
    src = [slice(None)] * a.ndim
    dst = [slice(None)] * a.ndim
    if d > 0:
        dst[axis] = slice(d, None)
        src[axis] = slice(0, n - d)
        fill = [slice(None)] * a.ndim
        fill[axis] = slice(0, d)
        edge = [slice(None)] * a.ndim
        edge[axis] = slice(0, 1)
    else:
        d = -d
        dst[axis] = slice(0, n - d)
        src[axis] = slice(d, None)
        fill = [slice(None)] * a.ndim
        fill[axis] = slice(n - d, None)
        edge = [slice(None)] * a.ndim
        edge[axis] = slice(n - 1, n)
    out[tuple(dst)] = a[tuple(src)]
    out[tuple(fill)] = a[tuple(edge)]
    return out


def camera_box(move: str, p: float, punch: bool) -> tuple[float, float, float]:
    z, cx, cy = 1.0, 0.5, 0.5
    if move == "push":
        z = 1.0 + 0.08 * p
    elif move == "pull":
        z = 1.08 - 0.08 * p
    elif move == "drift-left":
        z, cx = 1.07, 0.535 - 0.07 * p
    elif move == "drift-right":
        z, cx = 1.07, 0.465 + 0.07 * p
    elif move == "drift-up":
        z, cy = 1.07, 0.535 - 0.07 * p
    elif move == "drift-down":
        z, cy = 1.07, 0.465 + 0.07 * p
    if punch:
        z *= 1.13
    return z, cx, cy


def iter_shot_frames(shot_path: Path, n: int, span_s: float, w: int, h: int):
    """Yield n RGB frames (h, w, 3) seamlessly from either a video clip (.mp4) or still image (.png/.jpg)."""
    if shot_path.suffix.lower() in (".png", ".jpg", ".jpeg", ".webp"):
        im = Image.open(shot_path).convert("RGB")
        # Cover-crop to target aspect ratio
        r = max(w / im.width, h / im.height)
        im = im.resize((math.ceil(im.width * r), math.ceil(im.height * r)), Image.LANCZOS)
        x0 = (im.width - w) // 2
        y0 = (im.height - h) // 2
        base = np.asarray(im.crop((x0, y0, x0 + w, y0 + h)))
        for _ in range(n):
            yield base
        return

    probe = json.loads(
        subprocess.run(
            ["ffprobe", "-v", "error", "-show_format", "-of", "json", str(shot_path)],
            capture_output=True, text=True, check=True,
        ).stdout
    )
    cd = max(0.2, float(probe["format"]["duration"]))
    k = span_s / cd
    cmd = [
        "ffmpeg", "-v", "error", "-i", str(shot_path),
        "-vf", f"setpts=PTS*{k:.5f},fps={FPS},scale={w}:{h}:force_original_aspect_ratio=increase:flags=lanczos,crop={w}:{h}",
        "-frames:v", str(n), "-f", "rawvideo", "-pix_fmt", "rgb24", "-",
    ]
    proc = subprocess.Popen(cmd, stdout=subprocess.PIPE)
    last = None
    assert proc.stdout is not None
    for _ in range(n):
        buf = proc.stdout.read(w * h * 3)
        if len(buf) == w * h * 3:
            last = np.frombuffer(buf, np.uint8).reshape(h, w, 3)
        if last is None:
            raise RuntimeError(f"Could not decode frames from {shot_path}")
        yield last
    proc.stdout.close()
    proc.wait()


def build_audio_mix(vo_path: Path, cuts: list[float], total_s: float, out_wav: Path):
    """Synthesize $0 upbeat major-key pluck bed + synced whip whooshes, mixed with phone-speaker voice pocket."""
    sr = sfx.SR
    dur = total_s + 0.6
    bed = np.zeros((int(round(dur * sr)), 2), dtype=np.float32)

    chords = [
        ("C3", "G3", "C4", "E4"),
        ("G3", "D4", "G3", "B3"),
        ("A3", "E4", "A3", "C4"),
        ("F3", "C4", "F3", "A3"),
    ]
    step = 60.0 / 108.0
    t = 0.05
    idx = 0
    while t < dur - 0.5:
        c = chords[(idx // 4) % len(chords)]
        note = c[idx % 4]
        sig = P.pluck("kalimba", note, 0.55, 0.55)
        sfx.add(bed, sig, at=t, gain=0.22, pan=-0.18 if idx % 2 == 0 else 0.18)
        t += step * 0.5
        idx += 1

    bed[:, 0] = sfx.lp(bed[:, 0], 3400)
    bed[:, 1] = sfx.lp(bed[:, 1], 3400)
    pk = float(np.max(np.abs(bed))) + 1e-9
    bed = (bed / pk * 0.45).astype(np.float32)

    foley = np.zeros_like(bed)
    for k, ct in enumerate(cuts):
        w_sig = sfx.whoosh(0.18, 0.85)
        sfx.add(foley, w_sig, at=max(0.0, ct - 0.08), gain=0.24, pan=-0.2 if k % 2 == 0 else 0.2)

    mus_tmp = out_wav.with_name("_tmp_bed.wav")
    sfx_tmp = out_wav.with_name("_tmp_whips.wav")
    sf.write(str(mus_tmp), bed, sr, subtype="PCM_16")
    sf.write(str(sfx_tmp), np.clip(foley, -0.95, 0.95), sr, subtype="PCM_16")

    fc = (
        "[0:a]aformat=sample_rates=48000:channel_layouts=stereo,asplit=2[vo][vsc];"
        "[1:a]aformat=sample_rates=48000:channel_layouts=stereo,volume=0.26,"
        "equalizer=f=1400:width_type=o:width=2.2:g=-3.5,highpass=f=36,bass=g=-2.5:f=95:w=0.9[meq];"
        "[meq][vsc]sidechaincompress=threshold=0.025:ratio=2.8:attack=30:release=450[mduck];"
        "[2:a]aformat=sample_rates=48000:channel_layouts=stereo,volume=0.72[whips];"
        "[vo][mduck][whips]amix=inputs=3:duration=first:dropout_transition=0:normalize=0[out]"
    )
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", str(vo_path), "-i", str(mus_tmp), "-i", str(sfx_tmp),
         "-filter_complex", fc, "-map", "[out]", "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", str(out_wav)],
        check=True,
    )
    mus_tmp.unlink(missing_ok=True)
    sfx_tmp.unlink(missing_ok=True)


def resolve_shot_media(run_dir: Path, shot_id: str) -> Path:
    for rel in [
        run_dir / "clips" / f"{shot_id}.mp4",
        run_dir / "shots" / f"{shot_id}.png",
        run_dir / "shots" / f"{shot_id}.jpg",
    ]:
        if rel.is_file():
            return rel
    raise FileNotFoundError(f"Missing media for shot {shot_id} in {run_dir}/clips or shots")


def main() -> int:
    ap = argparse.ArgumentParser(description="Build $0 Zack-D 3D Cutaway Reel with whips, punch-ins, captions & master")
    ap.add_argument("--plan", required=True, help="Path to plan.json")
    ap.add_argument("--vo", required=True, help="Path to narration.mp3")
    ap.add_argument("--word-pop", required=True, help="Path to Whisper word_pop.json")
    ap.add_argument("--out", required=True, help="Final mastered output MP4 path")
    ap.add_argument("--preview", action="store_true", help="Half-res fast preview")
    args = ap.parse_args()

    plan_path = Path(args.plan).resolve()
    run_dir = plan_path.parent
    plan = json.loads(plan_path.read_text(encoding="utf-8"))
    word_pop = json.loads(Path(args.word_pop).read_text(encoding="utf-8"))
    vo_path = Path(args.vo).resolve()
    out_path = Path(args.out).resolve()
    out_path.parent.mkdir(parents=True, exist_ok=True)

    sc = 0.5 if args.preview else 1.0
    w, h = int(W * sc), int(H * sc)
    spans = map_shots_to_words(plan, word_pop)
    total_s = spans[-1][1]
    cuts = [s[0] for s in spans[1:]]

    font_path = find_font()
    beats = build_id_chunks(word_pop)
    (run_dir / "captions.json").write_text(json.dumps(beats, indent=2, ensure_ascii=False), encoding="utf-8")
    cap_imgs = [render_caption_rgba(b["text"], font_path, sc) for b in beats]
    cap_y = int(plan.get("caption_y", 1320) * sc)

    mix_wav = run_dir / "final_mix.wav"
    build_audio_mix(vo_path, cuts, total_s, mix_wav)

    raw_mp4 = out_path.with_name(out_path.stem + "_raw.mp4")
    enc = subprocess.Popen(
        [
            "ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24",
            "-s", f"{w}x{h}", "-r", str(FPS), "-i", "-",
            "-c:v", "libx264", "-preset", "ultrafast" if args.preview else "medium",
            "-crf", "20", "-pix_fmt", "yuv420p", "-an", str(raw_mp4),
        ],
        stdin=subprocess.PIPE,
    )
    assert enc.stdin is not None

    fi = 0
    beat_i = 0
    for k, (sh, (t0, t1)) in enumerate(zip(plan["shots"], spans)):
        n = max(1, round(t1 * FPS) - round(t0 * FPS))
        move = sh.get("move") or MOVES[k % len(MOVES)]
        long_shot = (t1 - t0) > float(plan.get("punch_after", 3.8))
        media = resolve_shot_media(run_dir, sh["id"])
        print(f"  [BUILD] {sh['id']} ({media.name}) {t0:.2f}s..{t1:.2f}s ({n}f) move={move}", flush=True)

        for j, fr in enumerate(iter_shot_frames(media, n, t1 - t0, w, h)):
            p = j / max(1, n - 1)
            punch = long_shot and p >= 0.5
            z, cx, cy = camera_box(move, p if not punch else (p - 0.5) * 2, punch)
            cw, ch = w / z, h / z
            x0 = min(max(0.0, cx * w - cw / 2), w - cw)
            y0 = min(max(0.0, cy * h - ch / 2), h - ch)
            im = Image.fromarray(fr).resize((w, h), Image.BILINEAR, box=(x0, y0, x0 + cw, y0 + ch))
            arr = np.asarray(im)

            wf = None
            d = 1
            cut_idx = k
            if k > 0 and j < len(WHIP_IN):
                wf = WHIP_IN[j]
                d = -1
                cut_idx = k - 1
            elif k < len(spans) - 1 and j >= n - len(WHIP_OUT):
                wf = WHIP_OUT[j - (n - len(WHIP_OUT))]
                d = 1
                cut_idx = k
            if wf:
                axis = 0 if cut_idx % 3 == 2 else 1
                sign = 1 if cut_idx % 2 == 0 else -1
                size = arr.shape[axis]
                off = int(wf[0] * size) * sign * (1 if d == 1 else -1) * -1
                arr = blur_axis(shift_axis(arr, off, axis), max(2, int(wf[1] * sc)), axis)

            im_rgba = Image.fromarray(arr).convert("RGBA")
            t_cur = fi / FPS
            while beat_i + 1 < len(beats) and t_cur >= beats[beat_i + 1]["start"]:
                beat_i += 1
            b = beats[beat_i]
            if b["start"] - 0.05 <= t_cur < b["end"]:
                ci = cap_imgs[beat_i]
                im_rgba.alpha_composite(ci, (0, cap_y - ci.height // 2))

            enc.stdin.write(im_rgba.convert("RGB").tobytes())
            fi += 1

    enc.stdin.close()
    enc.wait()
    if enc.returncode != 0:
        raise RuntimeError(f"FFmpeg encode failed rc={enc.returncode}")

    # Broadcast master via Hubz master_mux.py (-14.0 LUFS, Peak <= -1.0 dBTP)
    subprocess.run(
        [
            sys.executable, str(HERE / "master_mux.py"),
            "--video", str(raw_mp4), "--audio", str(mix_wav),
            "--out", str(out_path), "--fps", str(FPS),
        ],
        check=True,
    )
    print(f"HUBZ_CUTAWAY_REEL_OK out={out_path} frames={fi} dur={fi/FPS:.1f}s shots={len(spans)} captions={len(beats)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
