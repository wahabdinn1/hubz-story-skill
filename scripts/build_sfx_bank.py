#!/usr/bin/env python3
"""
Build the reusable Hubz Shared SFX & Ambience Bank (`assets/sfx/` + `catalog.json`).

Covers Season 3 Story (Horror/Comedy/Moral/Pamali), Season 2 (Sejarah & Sains),
and Long-Form 16:9 Documentaries using local offline generators (`earshot` CLI
without slow CLAP loads + deterministic 48 kHz numpy/scipy audio_engine synthesis).

Usage:
    python .agents/skills/hubz-story-skill/scripts/build_sfx_bank.py
    python .agents/skills/hubz-story-skill/scripts/build_sfx_bank.py --out assets/sfx --force
    python .agents/skills/hubz-story-skill/scripts/build_sfx_bank.py --only horror
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfilt

SCRIPT_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPT_DIR))
from audio_engine import sfx as proc_sfx
from win_encoding import ensure_utf8_output

TARGET_SR = 48000
MAX_PEAK_LINEAR = 10.0 ** (-1.5 / 20.0)  # -1.5 dBFS


def find_earshot() -> str:
    py_dir = Path(sys.executable).resolve().parent
    for name in ("earshot.exe", "earshot"):
        cand = py_dir / name
        if cand.is_file():
            return str(cand)
    found = shutil.which("earshot")
    if found:
        return found
    raise FileNotFoundError("earshot CLI not found in active venv or PATH")


def _equal_power_loop(stereo_buf: np.ndarray, crossfade_sec: float, sr: int = TARGET_SR) -> np.ndarray:
    """Turn a buffer of length (L + fade) into a seamless loopable buffer of length L."""
    fade_n = int(round(crossfade_sec * sr))
    if fade_n <= 0 or len(stereo_buf) <= 2 * fade_n:
        return stereo_buf
    core_len = len(stereo_buf) - fade_n
    out = stereo_buf[:core_len].copy()
    tail = stereo_buf[core_len:]
    t = np.linspace(0.0, 1.0, fade_n, dtype=np.float64)[:, None]
    fade_in = np.sin(0.5 * np.pi * t)
    fade_out = np.cos(0.5 * np.pi * t)
    out[:fade_n] = out[:fade_n] * fade_in + tail * fade_out
    return out


def _rms_db(x: np.ndarray) -> float:
    rms = float(np.sqrt(np.mean(np.square(x, dtype=np.float64))))
    return 20.0 * np.log10(max(rms, 1e-12))


def _ensure_peak_headroom(x: np.ndarray, target_peak: float = MAX_PEAK_LINEAR) -> np.ndarray:
    peak = float(np.max(np.abs(x))) if len(x) else 0.0
    if peak > target_peak and peak > 0:
        x = x * (target_peak / peak)
    return x


def gen_kos_fridge_neon_hum(dur_sec: float = 20.0, sr: int = TARGET_SR) -> np.ndarray:
    """Procedural 20s seamless Indonesian kos night bed: 50Hz fridge compressor + fluorescent neon buzz."""
    rng = np.random.default_rng(307)
    fade_sec = 1.5
    total_dur = dur_sec + fade_sec
    n = int(round(total_dur * sr))
    tt = np.arange(n, dtype=np.float64) / sr

    # Exact integer cycles across dur_sec (20s) for periodic hum components
    lfo = 1.0 + 0.08 * np.sin(2.0 * np.pi * 0.15 * tt)
    fridge = (
        0.52 * np.sin(2.0 * np.pi * 50.0 * tt)
        + 0.28 * np.sin(2.0 * np.pi * 100.0 * tt + 0.4)
        + 0.14 * np.sin(2.0 * np.pi * 150.0 * tt + 1.1)
    ) * lfo
    neon_buzz = (
        0.10 * np.sin(2.0 * np.pi * 100.0 * tt + 1.9)
        + 0.08 * np.sin(2.0 * np.pi * 200.0 * tt + 0.7)
        + 0.04 * np.sin(2.0 * np.pi * 300.0 * tt)
    )

    air_l = sosfilt(butter(2, [90.0, 950.0], "band", fs=sr, output="sos"), rng.standard_normal(n))
    air_r = sosfilt(butter(2, [90.0, 950.0], "band", fs=sr, output="sos"), rng.standard_normal(n))
    air_l = air_l / max(float(np.max(np.abs(air_l))), 1e-9) * 0.18
    air_r = air_r / max(float(np.max(np.abs(air_r))), 1e-9) * 0.18

    stereo = np.stack(
        [
            fridge * 0.72 + neon_buzz * 0.55 + air_l * 0.50,
            fridge * 0.70 + neon_buzz * 0.62 + air_r * 0.50,
        ],
        axis=1,
    )
    stereo = _equal_power_loop(stereo, fade_sec, sr=sr)
    # Target ~ -24 dBFS RMS so it sits subtly behind quiet dialog and cuts cleanly on hush
    target_rms = 10.0 ** (-24.0 / 20.0)
    cur_rms = float(np.sqrt(np.mean(stereo ** 2)))
    if cur_rms > 0:
        stereo *= target_rms / cur_rms
    return _ensure_peak_headroom(stereo).astype(np.float32)


def gen_office_ac_hum(dur_sec: float = 20.0, sr: int = TARGET_SR) -> np.ndarray:
    """Procedural 20s seamless Indonesian office room tone: soft AC airflow + faint 50Hz ballast."""
    rng = np.random.default_rng(303)
    fade_sec = 1.5
    total_dur = dur_sec + fade_sec
    n = int(round(total_dur * sr))
    tt = np.arange(n, dtype=np.float64) / sr

    sos_air = butter(2, [120.0, 850.0], "band", fs=sr, output="sos")
    sos_sub = butter(2, 160.0, "low", fs=sr, output="sos")
    air_l = sosfilt(sos_air, rng.standard_normal(n))
    air_r = sosfilt(sos_air, rng.standard_normal(n))
    sub = sosfilt(sos_sub, rng.standard_normal(n))
    hum = 0.06 * np.sin(2.0 * np.pi * 50.0 * tt) + 0.03 * np.sin(2.0 * np.pi * 100.0 * tt)

    air_l = air_l / max(float(np.max(np.abs(air_l))), 1e-9) * 0.45
    air_r = air_r / max(float(np.max(np.abs(air_r))), 1e-9) * 0.45
    sub = sub / max(float(np.max(np.abs(sub))), 1e-9) * 0.35

    stereo = np.stack([air_l + sub + hum, air_r + sub + hum], axis=1)
    stereo = _equal_power_loop(stereo, fade_sec, sr=sr)
    target_rms = 10.0 ** (-24.0 / 20.0)
    cur_rms = float(np.sqrt(np.mean(stereo ** 2)))
    if cur_rms > 0:
        stereo *= target_rms / cur_rms
    return _ensure_peak_headroom(stereo).astype(np.float32)


def gen_marker_stroke(sr: int = TARGET_SR) -> np.ndarray:
    x = proc_sfx.marker_stroke(d=0.45, squeak=True, v=0.82)
    return _ensure_peak_headroom(np.asarray(x, dtype=np.float32))


def gen_stamp_thud(sr: int = TARGET_SR) -> np.ndarray:
    x = proc_sfx.stamp_thud(v=0.82)
    return _ensure_peak_headroom(np.asarray(x, dtype=np.float32))


SFX_SPECS: list[dict] = [
    # 1. beds/ (11 loopable beds)
    {"id": "kos_fridge_neon_hum", "rel_path": "beds/kos_fridge_neon_hum.wav", "category": "beds", "tracks": ["S3"], "loopable": True, "kind": "proc", "fn": gen_kos_fridge_neon_hum, "usageHint": "Kos malam sunyi: dengung kulkas + lampu neon 50Hz; potong saat hush"},
    {"id": "room_tone_quiet", "rel_path": "beds/room_tone_quiet.wav", "category": "beds", "tracks": ["S3", "LF"], "loopable": True, "kind": "earshot_sound", "arg": "room_tone/quiet", "usageHint": "Ruang kamar tertutup netral untuk adegan dialog tenang/investigasi"},
    {"id": "office_ac_hum", "rel_path": "beds/office_ac_hum.wav", "category": "beds", "tracks": ["S3", "LF"], "loopable": True, "kind": "proc", "fn": gen_office_ac_hum, "usageHint": "Ambience AC kantor & bilik kerja untuk satir rapat/korporat"},
    {"id": "night_crickets", "rel_path": "beds/night_crickets.wav", "category": "beds", "tracks": ["S3"], "loopable": True, "kind": "earshot_sound", "arg": "night/crickets", "usageHint": "Jangkrik malam kebun/jalanan sepi dan punchline canggung"},
    {"id": "rain_tin_roof", "rel_path": "beds/rain_tin_roof.wav", "category": "beds", "tracks": ["S3", "S2"], "loopable": True, "kind": "earshot_sound", "arg": "rain/tin_roof", "usageHint": "Hujan di atap seng untuk adegan melankolis, pamali, dan sejarah"},
    {"id": "desk_fan", "rel_path": "beds/desk_fan.wav", "category": "beds", "tracks": ["S3"], "loopable": True, "kind": "earshot_recipe", "arg": "desk_fan", "dur": 12.0, "strip_lead_sec": 0.45, "loop_crossfade_sec": 0.8, "usageHint": "Dengung kipas angin kamar kos siang/malam tanpa klik sakelar awal"},
    {"id": "campfire_history", "rel_path": "beds/campfire_history.wav", "category": "beds", "tracks": ["S2", "S3"], "loopable": True, "kind": "earshot_sound", "arg": "fire/camp", "usageHint": "Gemericik api unggun/obor malam untuk kisah sejarah & cerita mistis"},
    {"id": "ocean_waves", "rel_path": "beds/ocean_waves.wav", "category": "beds", "tracks": ["S2", "LF"], "loopable": True, "kind": "earshot_sound", "arg": "waves/sand", "usageHint": "Ombak pantai tenang untuk babak maritim, pelayaran, atau refleksi"},
    {"id": "wind_open", "rel_path": "beds/wind_open.wav", "category": "beds", "tracks": ["S2", "S3"], "loopable": True, "kind": "earshot_sound", "arg": "wind/open", "usageHint": "Angin pesisir & pagi terbuka untuk S2-18 banjir rob dan S2-20 Hiroshima"},
    {"id": "stream_river", "rel_path": "beds/stream_river.wav", "category": "beds", "tracks": ["S2", "LF"], "loopable": True, "kind": "earshot_sound", "arg": "stream/river", "usageHint": "Arus pasang laut & aliran sungai Motoyasu untuk S2-18 dan S2-20"},
    {"id": "morning_birds", "rel_path": "beds/morning_birds.wav", "category": "beds", "tracks": ["LF", "S3"], "loopable": True, "kind": "earshot_sound", "arg": "forest/morning", "usageHint": "Suasana burung pagi untuk LF-15 berjemur pagi & LF-14 jalan pagi"},

    # 2. horror/ (6 files)
    {"id": "knock_door", "rel_path": "horror/knock_door.wav", "category": "horror", "tracks": ["S3"], "loopable": False, "kind": "earshot_sound", "arg": "door/knock", "usageHint": "Ketukan pintu/dinding tipis (pakai lowpassHz+pan untuk ketukan jauh)"},
    {"id": "knock_hollow", "rel_path": "horror/knock_hollow.wav", "category": "horror", "tracks": ["S3"], "loopable": False, "kind": "earshot_sound", "arg": "knock/hollow", "usageHint": "Ketukan kayu berongga / lemari tua jarak dekat"},
    {"id": "door_creak", "rel_path": "horror/door_creak.wav", "category": "horror", "tracks": ["S3"], "loopable": False, "kind": "earshot_sound", "arg": "door/creak", "usageHint": "Derit engsel pintu kamar sebelah perlahan terbuka"},
    {"id": "door_handle", "rel_path": "horror/door_handle.wav", "category": "horror", "tracks": ["S3"], "loopable": False, "kind": "earshot_sound", "arg": "door/opening", "usageHint": "Suara selot & gagang pintu ditekan pelan"},
    {"id": "step_tile", "rel_path": "horror/step_tile.wav", "category": "horror", "tracks": ["S3"], "loopable": False, "kind": "earshot_sound", "arg": "step/tile", "usageHint": "Langkah kaki di lantai keramik lorong kos"},
    {"id": "dark_drone", "rel_path": "horror/dark_drone.wav", "category": "horror", "tracks": ["S3", "S2"], "loopable": False, "kind": "earshot_sound", "arg": "drone/dark", "usageHint": "Sub-bass drone gelap tipis saat ketegangan naik"},

    # 3. daily/ (13 files)
    {"id": "phone_vibrate", "rel_path": "daily/phone_vibrate.wav", "category": "daily", "tracks": ["S3", "LF"], "loopable": False, "kind": "earshot_sound", "arg": "phone/vibrate", "usageHint": "Getar HP di meja kayu memecah sunyi"},
    {"id": "phone_ring", "rel_path": "daily/phone_ring.wav", "category": "daily", "tracks": ["S3"], "loopable": False, "kind": "earshot_sound", "arg": "phone/ring", "usageHint": "Nada dering telepon masuk tengah malam"},
    {"id": "wa_notify", "rel_path": "daily/wa_notify.wav", "category": "daily", "tracks": ["S3", "LF"], "loopable": False, "kind": "earshot_sound", "arg": "notify/pair", "usageHint": "Notifikasi pesan/transfer masuk"},
    {"id": "switch_wall", "rel_path": "daily/switch_wall.wav", "category": "daily", "tracks": ["S3"], "loopable": False, "kind": "earshot_sound", "arg": "switch/wall", "usageHint": "Klik sakelar lampu kamar kos dimatikan"},
    {"id": "typing_laptop", "rel_path": "daily/typing_laptop.wav", "category": "daily", "tracks": ["S3", "LF"], "loopable": False, "kind": "earshot_sound", "arg": "typing_key/laptop", "usageHint": "Ketikan tombol laptop kantor/kerja lembur"},
    {"id": "clock_tick", "rel_path": "daily/clock_tick.wav", "category": "daily", "tracks": ["S3", "LF"], "loopable": False, "kind": "earshot_sound", "arg": "clock/mechanical", "usageHint": "Detik jam dinding mekanik untuk adegan menunggu/kompresi waktu"},
    {"id": "cup_stir", "rel_path": "daily/cup_stir.wav", "category": "daily", "tracks": ["S3", "LF"], "loopable": False, "kind": "earshot_sound", "arg": "spoon/stir", "usageHint": "Sendok mengaduk cangkir kopi/teh warkop atau kantin"},
    {"id": "pan_sizzle", "rel_path": "daily/pan_sizzle.wav", "category": "daily", "tracks": ["S3", "LF"], "loopable": False, "kind": "earshot_sound", "arg": "pan/sizzle", "usageHint": "Suara wajan menggoreng gorengan/masakan rumah"},
    {"id": "alarm_beep", "rel_path": "daily/alarm_beep.wav", "category": "daily", "tracks": ["S2", "LF", "S3"], "loopable": False, "kind": "earshot_sound", "arg": "timer/done", "usageHint": "Alarm bangun tidur S2-19 jam 2 pagi & timer kebiasaan LF-05/LF-12"},
    {"id": "drink_pour", "rel_path": "daily/drink_pour.wav", "category": "daily", "tracks": ["LF", "S3"], "loopable": False, "kind": "earshot_sound", "arg": "drink/pour", "usageHint": "Tuang air putih/kopi ke gelas untuk LF-10 air 2 liter & LF-09 kopi"},
    {"id": "plate_ceramic", "rel_path": "daily/plate_ceramic.wav", "category": "daily", "tracks": ["LF", "S3"], "loopable": False, "kind": "earshot_sound", "arg": "plate/ceramic", "usageHint": "Dentingan piring makan untuk LF-07, LF-11, LF-12, dan LF-19 bekal"},
    {"id": "lighter_flick", "rel_path": "daily/lighter_flick.wav", "category": "daily", "tracks": ["LF", "S3"], "loopable": False, "kind": "earshot_sound", "arg": "lighter/flick", "usageHint": "Klik pemantik rokok untuk LF-16 berhenti rokok & vape"},
    {"id": "cough_person", "rel_path": "daily/cough_person.wav", "category": "daily", "tracks": ["LF", "S3"], "loopable": False, "kind": "earshot_sound", "arg": "cough/person", "usageHint": "Batuk paru/tersedak untuk LF-16 rokok & S3-12 pamali makan"},

    # 4. street/ (4 files)
    {"id": "motor_pass", "rel_path": "street/motor_pass.wav", "category": "street", "tracks": ["S3", "S2"], "loopable": False, "kind": "earshot_sound", "arg": "motorcycle/pass", "usageHint": "Motor melintas di jalanan malam atau depan kos"},
    {"id": "car_horn", "rel_path": "street/car_horn.wav", "category": "street", "tracks": ["S3", "S2"], "loopable": False, "kind": "earshot_sound", "arg": "car_horn/honk", "usageHint": "Klakson mobil/tikungan pamali jalan hutan"},
    {"id": "tire_screech", "rel_path": "street/tire_screech.wav", "category": "street", "tracks": ["S3", "S2"], "loopable": False, "kind": "earshot_sound", "arg": "tyres/screech", "usageHint": "Decit rem ban mendadak menghindari tabrakan"},
    {"id": "thunder_roll", "rel_path": "street/thunder_roll.wav", "category": "street", "tracks": ["S3", "S2"], "loopable": False, "kind": "earshot_sound", "arg": "thunder/roll", "usageHint": "Guntur jauh bergemuruh saat malam badai"},

    # 5. doc_lf/ (9 files)
    {"id": "camera_shutter", "rel_path": "doc_lf/camera_shutter.wav", "category": "doc_lf", "tracks": ["LF", "S2", "S3"], "loopable": False, "kind": "earshot_sound", "arg": "camera/shutter", "usageHint": "Jepretan kamera arsip, bukti foto, atau pamali foto bertiga"},
    {"id": "page_turn", "rel_path": "doc_lf/page_turn.wav", "category": "doc_lf", "tracks": ["LF", "S2"], "loopable": False, "kind": "earshot_sound", "arg": "page/turn", "usageHint": "Membalik halaman buku/manuskrip bukti"},
    {"id": "mouse_click", "rel_path": "doc_lf/mouse_click.wav", "category": "doc_lf", "tracks": ["LF", "S3"], "loopable": False, "kind": "earshot_sound", "arg": "click/mouse", "usageHint": "Klik mouse/zoom layar arsip digital atau kursor UI"},
    {"id": "marker_stroke", "rel_path": "doc_lf/marker_stroke.wav", "category": "doc_lf", "tracks": ["LF", "S2"], "loopable": False, "kind": "proc", "fn": gen_marker_stroke, "usageHint": "Goresan spidol cepat di papan tulis HubzWhiteboardCard"},
    {"id": "stamp_thud", "rel_path": "doc_lf/stamp_thud.wav", "category": "doc_lf", "tracks": ["LF", "S2", "S3"], "loopable": False, "kind": "proc", "fn": gen_stamp_thud, "usageHint": "Hentakan stempel vonis HubzEvidenceDesk atau cap dokumen"},
    {"id": "heartbeat_loop", "rel_path": "doc_lf/heartbeat_loop.wav", "category": "doc_lf", "tracks": ["LF", "S2", "S3"], "loopable": True, "kind": "earshot_sound", "arg": "heartbeat/pulse", "usageHint": "Detak jantung tegang loopable untuk sains tubuh/horor"},
    {"id": "book_open", "rel_path": "doc_lf/book_open.wav", "category": "doc_lf", "tracks": ["LF", "S2"], "loopable": False, "kind": "earshot_sound", "arg": "book/open", "usageHint": "Membuka buku cetak untuk LF-17 baca buku 20 menit"},
    {"id": "pencil_write", "rel_path": "doc_lf/pencil_write.wav", "category": "doc_lf", "tracks": ["LF", "S2"], "loopable": False, "kind": "earshot_sound", "arg": "pencil/write", "usageHint": "Goresan pensil/pulpen di kertas untuk LF-18 jurnal & LF-20 catatan"},
    {"id": "paper_rip", "rel_path": "doc_lf/paper_rip.wav", "category": "doc_lf", "tracks": ["LF", "S2"], "loopable": False, "kind": "earshot_sound", "arg": "paper/rip", "usageHint": "Sobekan amplop klinik LF-06 & kertas arsip S2-17/S2-20"},

    # 6. history_s2/ (8 files)
    {"id": "boom_heavy", "rel_path": "history_s2/boom_heavy.wav", "category": "history_s2", "tracks": ["S2", "LF"], "loopable": False, "kind": "earshot_sound", "arg": "boom/heavy", "usageHint": "Impact rendah berat untuk momen sejarah besar atau runtuhnya imperium"},
    {"id": "gong_swell", "rel_path": "history_s2/gong_swell.wav", "category": "history_s2", "tracks": ["S2", "LF"], "loopable": False, "kind": "earshot_sound", "arg": "swell/gong", "usageHint": "Swell logam misterius menjelang fakta sejarah/sains tak terduga"},
    {"id": "fire_whoosh", "rel_path": "history_s2/fire_whoosh.wav", "category": "history_s2", "tracks": ["S2", "LF"], "loopable": False, "kind": "earshot_sound", "arg": "fire/whoosh", "usageHint": "Semburan api dramatis untuk sains energi, roket, atau pertempuran"},
    {"id": "horse_trot", "rel_path": "history_s2/horse_trot.wav", "category": "history_s2", "tracks": ["S2", "LF"], "loopable": False, "kind": "earshot_sound", "arg": "horse/trot", "usageHint": "Derap langkah kuda untuk latar sejarah klasik"},
    {"id": "gate_metal", "rel_path": "history_s2/gate_metal.wav", "category": "history_s2", "tracks": ["S2"], "loopable": False, "kind": "earshot_sound", "arg": "gate/metal", "usageHint": "Gerbang besi berat untuk S2-15 pagar Berlin & S2-17 karantina Dubrovnik"},
    {"id": "chain_rattle", "rel_path": "history_s2/chain_rattle.wav", "category": "history_s2", "tracks": ["S2"], "loopable": False, "kind": "earshot_sound", "arg": "chain/rattle", "usageHint": "Gemerincing rantai besi gerbang sejarah S2-17"},
    {"id": "match_light", "rel_path": "history_s2/match_light.wav", "category": "history_s2", "tracks": ["S2", "S3"], "loopable": False, "kind": "earshot_sound", "arg": "match/light", "usageHint": "Goresan korek menyalakan lentera kertas S2-20"},
    {"id": "bronze_bell_toll", "rel_path": "history_s2/bronze_bell_toll.wav", "category": "history_s2", "tracks": ["S2"], "loopable": False, "kind": "earshot_sound", "arg": "gong/hit", "usageHint": "Denting lonceng/gong perunggu duka jauh untuk S2-17 Wabah Hitam"},

    # 7. transitions/ (5 files)
    {"id": "whoosh_fast", "rel_path": "transitions/whoosh_fast.wav", "category": "transitions", "tracks": ["S3", "S2", "LF"], "loopable": False, "kind": "earshot_sound", "arg": "whoosh_fast/crisp", "usageHint": "Whoosh cepat untuk whip pan atau pindah scene gesit"},
    {"id": "whoosh_big", "rel_path": "transitions/whoosh_big.wav", "category": "transitions", "tracks": ["S3", "S2", "LF"], "loopable": False, "kind": "earshot_sound", "arg": "whoosh_big/deep", "usageHint": "Whoosh berat untuk ganti babak atau cutaway skala besar"},
    {"id": "ui_pop", "rel_path": "transitions/ui_pop.wav", "category": "transitions", "tracks": ["S3", "S2", "LF"], "loopable": False, "kind": "earshot_sound", "arg": "ui_pop/soft", "usageHint": "Pop lembut saat balon chat WA, label, atau stiker muncul"},
    {"id": "gasp_breath", "rel_path": "transitions/gasp_breath.wav", "category": "transitions", "tracks": ["S3", "LF"], "loopable": False, "kind": "earshot_sound", "arg": "gasp/breath", "usageHint": "Tarik napas kaget mendadak tokoh sebelum jeda sunyi"},
    {"id": "sigh_person", "rel_path": "transitions/sigh_person.wav", "category": "transitions", "tracks": ["S3"], "loopable": False, "kind": "earshot_sound", "arg": "sigh/person", "usageHint": "Hela napas pasrah atau lega tokoh di komedi/drama moral"},
]


def _render_earshot_to_wav(earshot_exe: str | None, spec: dict, dest: Path, tmp_dir: Path, inproc_make=None) -> None:
    tmp_raw = tmp_dir / f"{spec['id']}_raw.wav"
    if inproc_make is not None:
        kwargs = {
            "out": str(tmp_raw),
            "sr": TARGET_SR,
            "bits": 16,
            "listen": False,
        }
        if spec["kind"] == "earshot_sound":
            kwargs["sound"] = spec["arg"]
        elif spec["kind"] == "earshot_recipe":
            kwargs["recipe"] = spec["arg"]
            if spec.get("dur"):
                kwargs["dur"] = float(spec["dur"])
        else:
            raise ValueError(f"Unsupported earshot kind: {spec['kind']}")
        inproc_make(**kwargs)
        if not tmp_raw.is_file():
            raise RuntimeError(f"earshot in-process make did not write {tmp_raw}")
    else:
        if not earshot_exe:
            raise FileNotFoundError("earshot CLI not found in active venv or PATH")
        cmd = [earshot_exe, "make", "--threads", "4", "-o", str(tmp_raw)]
        if spec["kind"] == "earshot_sound":
            cmd += ["--sound", spec["arg"]]
        elif spec["kind"] == "earshot_recipe":
            cmd += ["--recipe", spec["arg"]]
            if spec.get("dur"):
                cmd += ["--dur", str(spec["dur"])]
        else:
            raise ValueError(f"Unsupported earshot kind: {spec['kind']}")

        res = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8")
        if res.returncode != 0 or not tmp_raw.is_file():
            raise RuntimeError(f"earshot failed for {spec['id']}: {res.stderr or res.stdout}")

    # Normalize to 48kHz via ffmpeg if needed, then inspect & apply optional loop-trim in Python
    info_raw = sf.info(str(tmp_raw))
    if info_raw.samplerate != TARGET_SR or info_raw.subtype != "PCM_16":
        tmp_48k = tmp_dir / f"{spec['id']}_48k.wav"
        subprocess.run(
            ["ffmpeg", "-y", "-v", "error", "-i", str(tmp_raw), "-ar", str(TARGET_SR), "-c:a", "pcm_s16le", str(tmp_48k)],
            check=True,
            capture_output=True,
            text=True,
        )
        read_path = tmp_48k
    else:
        read_path = tmp_raw
    data, sr = sf.read(str(read_path), dtype="float32", always_2d=True)

    strip_lead = float(spec.get("strip_lead_sec", 0.0))
    if strip_lead > 0.0:
        lead_samples = int(round(strip_lead * sr))
        if len(data) > lead_samples + sr:
            data = data[lead_samples:]

    xfade = float(spec.get("loop_crossfade_sec", 0.0))
    if xfade > 0.0 and len(data) > int(round(2.5 * xfade * sr)):
        data = _equal_power_loop(data, xfade, sr=sr)

    # Collapse duplicate mono-in-stereo files to clean mono for non-bed point sources, keep beds stereo
    if spec["category"] != "beds" and data.shape[1] == 2 and np.allclose(data[:, 0], data[:, 1], atol=1e-4):
        out_arr = data[:, 0]
    else:
        out_arr = data[:, 0] if data.shape[1] == 1 else data

    out_arr = _ensure_peak_headroom(out_arr)
    dest.parent.mkdir(parents=True, exist_ok=True)
    sf.write(str(dest), out_arr, TARGET_SR, subtype="PCM_16")


def build_bank(out_dir: Path, *, force: bool = False, only: str | None = None) -> dict:
    inproc_make = None
    earshot_exe = None
    try:
        from earshot.make import make as inproc_make
    except ImportError:
        earshot_exe = find_earshot()
    out_dir.mkdir(parents=True, exist_ok=True)

    specs = [s for s in SFX_SPECS if only is None or s["category"] == only]
    if not specs:
        available = sorted({s["category"] for s in SFX_SPECS})
        raise SystemExit(f"No specs matched --only={only}. Valid categories: {', '.join(available)}")

    generated = 0
    reused = 0

    with tempfile.TemporaryDirectory(prefix="hubz_sfx_") as tmp:
        tmp_dir = Path(tmp)
        for spec in specs:
            dest = out_dir / spec["rel_path"]
            if dest.is_file() and not force:
                reused += 1
                continue
            if spec["kind"] == "proc":
                arr = spec["fn"]()
                dest.parent.mkdir(parents=True, exist_ok=True)
                sf.write(str(dest), arr, TARGET_SR, subtype="PCM_16")
            else:
                _render_earshot_to_wav(earshot_exe, spec, dest, tmp_dir, inproc_make=inproc_make)
            generated += 1

    # Always write full catalog covering all specs present on disk
    entries = []
    missing = []
    silent = []
    for spec in SFX_SPECS:
        dest = out_dir / spec["rel_path"]
        if not dest.is_file():
            missing.append(spec["rel_path"])
            continue
        info = sf.info(str(dest))
        audio, _ = sf.read(str(dest), dtype="float32", always_2d=True)
        rms_db = _rms_db(audio)
        peak_db = 20.0 * np.log10(max(float(np.max(np.abs(audio))), 1e-12))
        if rms_db < -60.0 or info.samplerate != TARGET_SR or info.duration <= 0.03:
            silent.append((spec["rel_path"], round(rms_db, 1), info.samplerate, round(info.duration, 3)))
        source = (
            f"earshot:{spec['arg']}"
            if spec["kind"] in ("earshot_sound", "earshot_recipe")
            else "hubz_procedural_48k"
        )
        entries.append({
            "id": spec["id"],
            "path": f"assets/sfx/{spec['rel_path']}",
            "relativePath": spec["rel_path"],
            "category": spec["category"],
            "tracks": spec["tracks"],
            "durationSec": round(float(info.duration), 3),
            "sampleRate": int(info.samplerate),
            "channels": int(info.channels),
            "rmsDb": round(rms_db, 1),
            "peakDb": round(peak_db, 1),
            "loopable": bool(spec["loopable"]),
            "source": source,
            "usageHint": spec["usageHint"],
        })

    catalog = {
        "schemaVersion": "1.0.0",
        "generatedAt": dt.datetime.now(dt.timezone.utc).astimezone().isoformat(timespec="seconds"),
        "baseDir": "assets/sfx",
        "totalCount": len(entries),
        "categories": sorted({e["category"] for e in entries}),
        "sounds": entries,
    }
    catalog_path = out_dir / "catalog.json"
    catalog_path.write_text(json.dumps(catalog, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    return {
        "outDir": str(out_dir),
        "catalogPath": str(catalog_path),
        "generated": generated,
        "reused": reused,
        "totalCatalog": len(entries),
        "missing": missing,
        "invalid": silent,
    }


def main(argv=None) -> int:
    ensure_utf8_output()
    ap = argparse.ArgumentParser(description="Build Hubz Shared SFX & Ambience Bank (48 kHz WAV + catalog.json)")
    ap.add_argument("--out", type=Path, default=Path("assets/sfx"), help="Output directory (default: assets/sfx)")
    ap.add_argument("--force", action="store_true", help="Regenerate existing WAV files")
    ap.add_argument("--only", type=str, default=None, help="Only build one category (beds, horror, daily, street, doc_lf, history_s2, transitions)")
    args = ap.parse_args(argv)

    summary = build_bank(args.out.resolve(), force=args.force, only=args.only)
    print(json.dumps(summary, indent=2))
    if summary["missing"] or summary["invalid"]:
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
