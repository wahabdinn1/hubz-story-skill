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


def render_dataviz_stem(
    events: list[dict],
    dur_sec: float,
    gain: float = 0.42,
) -> np.ndarray:
    """Render a stereo 48 kHz sonification + pencil-foley stem for `HubzDataSketch` events.

    Each event dict: `{"t": float, "v": float (0..1.5), "break": bool (opt), "note": bool (opt)}`.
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
        place(pencil_tap(vel=0.18, pitch=0.92 + 0.25 * min(1.2, v)), t0, gain, pan=pan * 0.6)

        if ev.get("break"):
            place(frame_break_hit(vel=0.52), t0, gain * 1.1, pan=0.0)
        if ev.get("note"):
            place(pencil_scratch(dur=0.38, vel=0.14), t0 + 0.16, gain, pan=pan * 0.5)

    return np.clip(buf, -0.95, 0.95)
