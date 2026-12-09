#!/usr/bin/env python3
"""Hubz Story Data-Storytelling Sonification & Pencil Foley Engine (48 kHz, pure numpy).

Adapted from `lemo-opuscar/styles/dataviz/demo/music/score.py` (MIT license) for
reusable Long-Form 16:9 and Shorts 9:16 data segments (`HubzDataSketch.tsx`):
- `plonk()`: warm wooden low-pass-gate FM voice (pitch rises with data value; wood -> metallic tension)
- `pencil_tap()` / `pencil_scratch()` / `frame_break_hit()`: tactile paper & graphite foley
- `render_dataviz_stem()`: turns timestamped data points into a stereo 48 kHz numpy audio stem
"""
from __future__ import annotations

import numpy as np
from . import sfx

SR = sfx.SR
PENTA_DEGREES = (2, 4, 6, 9, 11)  # D major pentatonic pitch classes (warm, pleasant)


def _hz(midi: float) -> float:
    return 440.0 * (2.0 ** ((midi - 69.0) / 12.0))


def value_to_midi(norm_v: float, base_midi: float = 62.0, span_semitones: float = 18.0) -> float:
    """Map normalized value (0..1+) to MIDI pitch: low values snap to pentatonic, extremes slide freely."""
    m = base_midi + norm_v * span_semitones
    if norm_v < 0.55:
        candidates = [(abs(m - (octv * 12 + pc)), octv * 12 + pc) for octv in range(4, 9) for pc in PENTA_DEGREES]
        return float(min(candidates)[1])
    if norm_v < 0.85:
        return float(round(m))
    return float(m)


def plonk(
    freq_hz: float,
    tau: float = 0.28,
    vel: float = 0.8,
    fm_index: float = 0.45,
    detune_cents: float = 0.0,
    dur: float | None = None,
) -> np.ndarray:
    """Warm wooden low-pass-gate FM data note (woody at low values, brighter/tense at spikes)."""
    d = dur if dur is not None else min(3.2, tau * 6.5 + 0.05)
    t = np.arange(int(round(d * SR)), dtype=np.float32) / SR
    env = np.exp(-t / max(0.02, tau))
    att_n = min(len(env), int(0.003 * SR))
    if att_n > 0:
        env[:att_n] *= np.linspace(0.0, 1.0, att_n, dtype=np.float32)
    benv = np.exp(-t / max(0.015, tau * 0.55))

    def osc(f: float) -> np.ndarray:
        mod = np.sin(2.0 * np.pi * f * 2.0 * t) * fm_index * benv
        return np.sin(2.0 * np.pi * f * t + mod) + 0.22 * np.sin(4.0 * np.pi * f * t + mod * 0.5) * benv

    x = osc(freq_hz)
    if detune_cents != 0.0:
        x = 0.64 * x + 0.48 * osc(freq_hz * (2.0 ** (detune_cents / 1200.0)))
    thump = np.sin(2.0 * np.pi * 110.0 * t) * np.exp(-t / 0.012) * 0.14
    out = (x * env + thump) * vel
    return sfx.lp(out, 3600.0, o=2).astype(np.float32)


def pencil_tap(vel: float = 0.22, pitch: float = 1.0) -> np.ndarray:
    """Short wooden-graphite tap as the pencil lands on paper."""
    d = 0.055
    t = np.arange(int(round(d * SR)), dtype=np.float32) / SR
    rng = np.random.default_rng(109)
    body = np.sin(2.0 * np.pi * (420.0 * pitch) * t) * np.exp(-t / 0.008)
    grit = sfx.bp(rng.standard_normal(len(t)).astype(np.float32), 1600.0, 3400.0, o=2) * np.exp(-t / 0.009)
    return ((body * 0.45 + grit * 0.75) * vel).astype(np.float32)


def pencil_scratch(dur: float = 0.35, vel: float = 0.12) -> np.ndarray:
    """Soft graphite-on-cream-paper scratch for handwritten notes or axis rules."""
    n = max(16, int(round(dur * SR)))
    t = np.arange(n, dtype=np.float32) / SR
    rng = np.random.default_rng(211)
    grain = sfx.bp(rng.standard_normal(n).astype(np.float32), 1400.0, 3500.0, o=2)
    env = np.sin(np.pi * np.clip(t / max(1e-4, dur), 0.0, 1.0)) * (0.7 + 0.3 * np.sin(2.0 * np.pi * 14.0 * t))
    return (grain * env * vel).astype(np.float32)


def frame_break_hit(vel: float = 0.48) -> np.ndarray:
    """Low paper-puncture boom + crisp wood snap when a chart spike breaks the top frame."""
    d = 0.85
    t = np.arange(int(round(d * SR)), dtype=np.float32) / SR
    f_sweep = 44.0 + 36.0 * np.exp(-t / 0.05)
    ph = np.cumsum(f_sweep) / SR
    boom = np.sin(2.0 * np.pi * ph) * np.exp(-t / 0.32)
    snap = sfx.clack(pitch=1.35, v=0.55)
    out = boom * 0.75
    out[: min(len(out), len(snap))] += snap[: min(len(out), len(snap))] * 0.5
    return (sfx.lp(out, 3600.0, o=2) * vel).astype(np.float32)


def wood_click(vel: float = 0.24, pitch: float = 1.0) -> np.ndarray:
    """Crisp wooden pencil/ratchet-tooth click (startle, 4-step rescale, flip landing)."""
    d = 0.075
    t = np.arange(int(round(d * SR)), dtype=np.float32) / SR
    rng = np.random.default_rng(int(pitch * 997) % 10000)
    tones = (
        0.58 * np.sin(2.0 * np.pi * (820.0 * pitch) * t) * np.exp(-t / 0.017)
        + 0.36 * np.sin(2.0 * np.pi * (1650.0 * pitch) * t) * np.exp(-t / 0.010)
        + 0.22 * np.sin(2.0 * np.pi * (2850.0 * pitch) * t) * np.exp(-t / 0.006)
    )
    tick = sfx.bp(rng.standard_normal(len(t)).astype(np.float32), 2000.0, 3600.0, o=2) * np.exp(-t / 0.0025) * 0.45
    return ((tones + tick) * vel).astype(np.float32)


def ruler_hiss(dur: float = 0.72, vel: float = 0.09) -> np.ndarray:
    """Steady brightening graphite-along-ruler hiss while axes grow."""
    n = max(32, int(round(dur * SR)))
    t = np.arange(n, dtype=np.float32) / SR
    rng = np.random.default_rng(313)
    raw = rng.standard_normal(n).astype(np.float32)
    hiss = sfx.bp(raw, 1300.0, 3400.0, o=2)
    env = np.minimum(1.0, t / 0.04) * np.minimum(1.0, (dur - t) / 0.08) * (0.65 + 0.35 * (t / max(1e-4, dur)))
    return (hiss * env * vel).astype(np.float32)


def pencil_flip_whoosh(vel: float = 0.16) -> np.ndarray:
    """Light airy spin as the red-blue pencil flips end-over-end in mid-air."""
    d = 0.34
    t = np.arange(int(round(d * SR)), dtype=np.float32) / SR
    rng = np.random.default_rng(409)
    air = sfx.bp(rng.standard_normal(len(t)).astype(np.float32), 700.0, 2600.0, o=2)
    env = np.sin(np.pi * np.clip(t / d, 0.0, 1.0)) ** 1.6
    return (air * env * vel).astype(np.float32)


def render_dataviz_stem(
    events: list[dict],
    dur_sec: float,
    gain: float = 0.42,
    axis_grow_sec: float | None = None,
    morph_sec: float | None = None,
) -> np.ndarray:
    """Render a stereo 48 kHz sonification + pencil-foley stem for `HubzDataSketch` events.

    Each event dict: `{"t": float, "v": float (0..1.5), "break": bool (opt), "note": bool (opt)}`.
    Optional `axis_grow_sec` adds a ruler hiss; `morph_sec` adds a stereo paper sweep + glissando replay.
    """
    n_total = int(round(dur_sec * SR))
    buf = np.zeros((n_total, 2), dtype=np.float32)
    ordered = sorted(events, key=lambda e: float(e["t"]))

    def place(mono: np.ndarray, t_sec: float, g: float, pan: float = 0.0) -> None:
        i0 = int(round(t_sec * SR))
        if i0 < 0 or i0 >= n_total:
            return
        i1 = min(n_total, i0 + len(mono))
        seg = mono[: i1 - i0]
        ang = (np.clip(pan, -0.8, 0.8) + 1.0) * np.pi / 4.0
        buf[i0:i1, 0] += seg * g * np.cos(ang)
        buf[i0:i1, 1] += seg * g * np.sin(ang)

    if axis_grow_sec is not None:
        place(ruler_hiss(dur=0.75, vel=0.11), float(axis_grow_sec), gain, pan=-0.1)

    cnt = max(1, len(ordered))
    for i, ev in enumerate(ordered):
        t0 = float(ev["t"])
        v = float(ev.get("v", 0.5))
        gap_next = float(ordered[i + 1]["t"]) - t0 if i + 1 < len(ordered) else 1.5
        tau = float(np.clip(gap_next * 0.65, 0.09, 0.65))
        fm_idx = float(np.interp(v, [0.0, 0.5, 1.0, 1.4], [0.30, 0.65, 1.45, 2.40]))
        detune = float(max(0.0, (v - 0.85) * 45.0))
        pan = -0.35 + 0.70 * (i / max(1, cnt - 1))

        note_wav = plonk(_hz(value_to_midi(v)), tau=tau, vel=0.78, fm_index=fm_idx, detune_cents=detune)
        place(note_wav, t0, gain, pan=pan)
        place(pencil_tap(vel=0.20, pitch=0.92 + 0.25 * min(1.2, v)), t0, gain, pan=pan * 0.6)

        if ev.get("break"):
            place(frame_break_hit(vel=0.54), t0, gain * 1.12, pan=0.05)
            place(wood_click(vel=0.18, pitch=1.30), t0 + 0.04, gain, pan=0.12)      # startle recoil
            place(pencil_flip_whoosh(vel=0.18), t0 + 0.32, gain, pan=0.12)          # 3D mid-air flip
            place(wood_click(vel=0.26, pitch=0.90), t0 + 0.66, gain, pan=0.12)      # red-tip landing
            for k in range(4):                                                       # 4-click ratchet rescale
                place(wood_click(vel=0.22, pitch=1.28 + 0.14 * k), t0 + 0.42 + k * 0.17, gain, pan=-0.30)
        if ev.get("note"):
            note_delay = 0.78 if ev.get("break") else 0.18
            place(pencil_scratch(dur=0.68, vel=0.15), t0 + note_delay, gain, pan=pan * 0.5)

    if morph_sec is not None and ordered:
        # Left -> right paper sweep + glistening replay glissando across every data point
        sw_d = 1.15
        sw_n = int(round(sw_d * SR))
        sw_t = np.arange(sw_n, dtype=np.float32) / SR
        rng = np.random.default_rng(701)
        sw = sfx.bp(rng.standard_normal(sw_n).astype(np.float32), 600.0, 2800.0, o=2) * np.sin(np.pi * sw_t / sw_d) ** 1.4
        i0 = int(round(float(morph_sec) * SR))
        if 0 <= i0 < n_total:
            i1 = min(n_total, i0 + sw_n)
            seg_sw = sw[: i1 - i0] * gain * 0.22
            pan_ramp = np.linspace(0.0, np.pi / 2.0, len(seg_sw), dtype=np.float32)
            buf[i0:i1, 0] += seg_sw * np.cos(pan_ramp)
            buf[i0:i1, 1] += seg_sw * np.sin(pan_ramp)
        for i, ev in enumerate(ordered):
            frac = i / max(1, cnt - 1)
            gt = float(morph_sec) + frac * 0.85
            gv = float(ev.get("v", 0.5))
            g_note = plonk(_hz(value_to_midi(gv) + 12.0), tau=0.16, vel=0.38, fm_index=0.55)
            place(g_note, gt, gain * 0.72, pan=-0.50 + 1.00 * frac)

    return np.clip(buf, -0.95, 0.95)
