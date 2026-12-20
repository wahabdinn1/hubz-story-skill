#!/usr/bin/env python3
"""
Reusable B6+ v4 Formal QC helper:
  1. 1-fps pixel anomaly scanner (bright whiteout, dark frames, green/magenta chroma leaks)
  2. publishing/metadata.md copy linter (0 em-dashes, 0 phonetic leaks, 0 uppercase hashtags)

Usage:
  python qc_pixel_scan.py --video path/to/final.mp4
  python qc_pixel_scan.py --metadata path/to/publishing/metadata.md
"""

import argparse
import json
import math
import re
import subprocess
import sys
import tempfile
from pathlib import Path
import numpy as np
from PIL import Image


def scan_video(mp4_path: Path, ignore_secs: set[int] | None = None) -> bool:
    ignore_secs = ignore_secs or set()
    with tempfile.TemporaryDirectory() as td:
        subprocess.run(
            ["ffmpeg", "-hide_banner", "-loglevel", "error", "-i", str(mp4_path), "-vf", "fps=1,scale=270:480", f"{td}/f_%03d.png"],
            check=True,
        )
        files = sorted(Path(td).glob("f_*.png"))
        bright, dark, green_leak, mag_leak = [], [], [], []
        for i, f in enumerate(files):
            arr = np.array(Image.open(f).convert("RGB")).astype(np.float32)
            mean_luma = float(arr.mean())
            if i not in ignore_secs:
                if mean_luma > 244:
                    bright.append((i, round(mean_luma, 1)))
                if mean_luma < 14:
                    dark.append((i, round(mean_luma, 1)))
            g_ex = float(((arr[:, :, 1] - np.maximum(arr[:, :, 0], arr[:, :, 2])) > 75).mean())
            m_ex = float(((np.minimum(arr[:, :, 0], arr[:, :, 2]) - arr[:, :, 1]) > 75).mean())
            if g_ex > 0.01:
                green_leak.append((i, round(g_ex * 100, 2)))
            if m_ex > 0.01:
                mag_leak.append((i, round(m_ex * 100, 2)))

        def filter_transition_dips(hits: list[tuple[int, float]], hard_fn) -> tuple[list[tuple[int, float]], list[tuple[int, float]]]:
            idx_set = {sec for sec, _ in hits}
            hard, soft = [], []
            for sec, val in hits:
                consecutive = (sec - 1 in idx_set) or (sec + 1 in idx_set)
                if consecutive or hard_fn(val):
                    hard.append((sec, val))
                else:
                    soft.append((sec, val))
            return hard, soft

        hard_bright, soft_bright = filter_transition_dips(bright, lambda v: v > 250.0)
        hard_dark, soft_dark = filter_transition_dips(dark, lambda v: v < 3.0)
        print(
            f"1FPS_SCAN frames={len(files)} bright={hard_bright} dark={hard_dark} "
            f"transition_warn_bright={soft_bright} transition_warn_dark={soft_dark} "
            f"green_leak={green_leak} mag_leak={mag_leak}"
        )
        return not (hard_bright or hard_dark or green_leak or mag_leak)


TEXTBOOK_TELLS_RE = re.compile(
    r"\b("
    r"merupakan|yakni|yaitu|tersebut|sehingga|namun|"
    r"oleh\s+karena\s+itu|hal\s+ini\s+(?:disebabkan|menunjukkan|membuktikan)|"
    r"secara\s+(?:ilmiah|fisiologis|geologis|historis|teknis)|"
    r"berkaitan\s+dengan|dapat\s+disimpulkan|"
    r"mengalami\s+(?:peningkatan|penurunan|perubahan)|"
    r"berdasarkan\s+(?:penelitian|studi|data|riset)|"
    r"melakukan\s+penelitian|poin\s+pertama|poin\s+kedua|"
    r"resmi\s+ditetapkan\s+sebagai|berfungsi\s+(?:untuk|sebagai)|"
    r"mensyaratkan|supaya\s+tidak|itu\s+alasan|"
    r"bukan\s+\S+(?:\s+\S+){0,3},?\s+melainkan|"
    r"menyesap|menyeruput|meneguk|berkapasitas|bermigrasi|"
    r"memancarkan\s+pijar|merontokkan|menyandarkan\s+punggung|"
    r"terlindungi|membentang|mengernyit(?:kan)?|"
    r"mengerutkan\s+(?:kening|dahi)|gawai|membeku|"
    r"ponsel|pindai|memindai|pengisi\s+daya|mengklik|keanggotaan"
    r")\b",
    re.I,
)


def find_textbook_tells(text: str) -> list[str]:
    return sorted({m.group(0).lower() for m in TEXTBOOK_TELLS_RE.finditer(text)})


FORCED_SLANG_RE = re.compile(
    r"\b("
    r"mulur\s+memanjang|ngalirin|ngunci|nyobek|nyoret|nunjuk|ngangkat|"
    r"ngapus|matiin|nenangin|tewasin|nyepetin|mandangin|buktiin|"
    r"nyender\s+di\s+rumput|air\s+asing"
    r")\b",
    re.I,
)
SOLEMN_SLANG_RE = re.compile(
    r"\b(doang|banget|nggak|udah|gitu|gini|kayak|aja|bakal|biar)\b",
    re.I,
)


def find_forced_slang(text: str) -> list[str]:
    return sorted({m.group(0).lower() for m in FORCED_SLANG_RE.finditer(text)})


def find_solemn_slang(text: str) -> list[str]:
    return sorted({m.group(0).lower() for m in SOLEMN_SLANG_RE.finditer(text)})


_SPEAKER_PREFIX_RE = re.compile(
    r"^(?:Wanita|Cindy|Sari|Ibu|Host|Aji|Pak\s+Joko|Pria2|Petugas|Kakek|Kenji)\s*:\s*",
    re.I,
)
_INLINE_CUE_RE = re.compile(r"^\[[^\]]+\]\s*")


def _strip_script_markup(text: str) -> str:
    """Strip leading speaker prefixes and inline '[delivery cue]' tags per line."""
    cleaned: list[str] = []
    for raw in text.splitlines():
        ln = raw.strip()
        if not ln:
            continue
        ln = _INLINE_CUE_RE.sub("", _SPEAKER_PREFIX_RE.sub("", ln)).strip()
        if ln:
            cleaned.append(ln)
    return "\n".join(cleaned)


def lint_script_text(
    text: str, tone: str = "casual", word_bounds: tuple[int, int] | None = None
) -> list[str]:
    errors: list[str] = []
    if re.search(r"[\u2014\u2013]| -- ", text):
        errors.append("script_has_forbidden_dash")
    cleaned_text = _strip_script_markup(text)
    lines = [l.strip() for l in cleaned_text.splitlines() if l.strip()]
    words = re.findall(r"[A-Za-zÀ-ÿ0-9'-]+", cleaned_text)
    if word_bounds is not None:
        lo, hi = word_bounds
        if not (lo <= len(words) <= hi):
            errors.append(f"script_words={len(words)}_outside_{lo}_{hi}")
    digit_lines = [i + 1 for i, l in enumerate(lines) if re.search(r"\d", l)]
    if digit_lines:
        errors.append(f"script_raw_digits_lines={digit_lines}")
    tells = find_textbook_tells(cleaned_text)
    if tells:
        errors.append(f"script_textbook_tells={tells}")
    forced = find_forced_slang(cleaned_text)
    if forced:
        errors.append(f"script_forced_slang={forced}")
    if tone == "solemn":
        solemn = find_solemn_slang(cleaned_text)
        if solemn:
            errors.append(f"script_solemn_slang={solemn}")
    return errors


def lint_script_file(
    script_path: Path, tone: str = "casual", word_bounds: tuple[int, int] | None = None
) -> bool:
    if not script_path.is_file():
        print(f"SCRIPT_LINT file={script_path.name} errors=['missing_script']")
        return False
    raw = script_path.read_text(encoding="utf-8")
    words = re.findall(r"[A-Za-zÀ-ÿ0-9'-]+", _strip_script_markup(raw))
    errors = lint_script_text(raw, tone=tone, word_bounds=word_bounds)
    print(f"SCRIPT_LINT file={script_path.name} tone={tone} words={len(words)} errors={errors}")
    return len(errors) == 0


def lint_metadata(md_path: Path) -> bool:
    text = md_path.read_text(encoding="utf-8")
    em = text.count("\u2014")
    phon = len(re.findall(r"awloh|rosululloh|sholat|sholeh|al-kuran", text, re.I))
    tags = re.findall(r"(?m)(?:^|\s)(#[A-Za-z0-9_]+)", text)
    up_tags = [t for t in tags if t != t.lower()]
    forbidden = [t for t in tags if t.lower() in {"#fyp", "#viral", "#reels", "#foryou", "#foryoupage"}]
    is_longform = bool(
        re.search(r"(?im)^##+\s*[^\n]*YouTube\s+Long-?Form|^###\s+Pilihan\s+Judul\s+YouTube\b", text)
        or "longform" in str(md_path.resolve()).lower()
    )
    # Catch YouTube Shorts timeline timestamps (00:00 etc.); longform uses them as required chapters
    timelines = re.findall(r"(?m)^\s*0\d:\d{2}\s+\S+", text)
    timeline_ok = (len(timelines) >= 3 and any(t.lstrip().startswith("00:00") for t in timelines)) if is_longform else (len(timelines) == 0)
    has_pinned = bool(re.search(r"(?im)^##\s*4\.\s*(pinned|first)\s+comment", text))
    has_checklist = bool(re.search(r"(?im)^##\s*5\.\s*pre-publish\s+checklist", text))

    # Hubz Publisher (local-social-publisher) parser contract checks:
    # Separate H3 headings for YouTube Titles & Description + inline backtick Tags backend line.
    yt_title_pat = (
        r"(?ims)^###\s+(?:YouTube\s+(?:Shorts|Long-?Form)[^\n]*Judul|Pilihan\s+Judul\s+YouTube)[^\n]*\n+```(?:text)?\n.+?\n```"
        if is_longform
        else r"(?ims)^###\s+YouTube\s+Shorts[^\n]*Judul[^\n]*\n+```(?:text)?\n.+?\n```"
    )
    yt_desc_pat = (
        r"(?ims)^###\s+(?:YouTube\s+(?:Shorts|Long-?Form)[^\n]*Deskripsi|Deskripsi\s+YouTube)[^\n]*\n+```(?:text)?\n.+?\n```"
        if is_longform
        else r"(?ims)^###\s+YouTube\s+Shorts[^\n]*Deskripsi[^\n]*\n+```(?:text)?\n.+?\n```"
    )
    has_yt_titles = bool(re.search(yt_title_pat, text))
    has_yt_desc = bool(re.search(yt_desc_pat, text))
    has_yt_tags = bool(re.search(r"(?im)^\*\*Tags\s+backend\s+YouTube\s+Studio[^\n]*\*\*\s*\n+`[^`\n]+,[^`\n]+`", text))
    has_ig = True if is_longform else bool(re.search(r"(?im)^###\s+Instagram\s+Reels\b", text))
    has_fb = bool(re.search(r"(?im)^##+\s*(?:\d+\.\s*)?Facebook\b", text))
    has_tt = True if is_longform else bool(re.search(r"(?im)^###\s+TikTok\b", text))
    pinned_sec = re.search(
        r"(?is)(?:^|\r?\n)##\s+(?:\d+\.\s+)?Pinned Comment[^\r\n]*\r?\n([\s\S]*?)(?=\r?\n---|\r?\n##\s+|$)",
        text,
    )
    has_pinned_bq = bool(
        pinned_sec and any(ln.strip().startswith(">") and len(ln.strip()) > 2 for ln in pinned_sec.group(1).splitlines())
    )
    fenced_blocks = "\n".join(re.findall(r"```[a-zA-Z0-9_-]*\r?\n([\s\S]*?)```", text))
    pinned_lines = "\n".join(
        ln.lstrip("> ").strip()
        for ln in (pinned_sec.group(1).splitlines() if pinned_sec else [])
        if ln.strip().startswith(">")
    )
    textbook_tells = find_textbook_tells(fenced_blocks + "\n" + pinned_lines)

    parser_missing = [
        name
        for name, ok_flag in (
            ("H3_YT_Judul", has_yt_titles),
            ("H3_YT_Deskripsi", has_yt_desc),
            ("YT_Tags_backend_inline", has_yt_tags),
            ("H3_Instagram", has_ig),
            ("H3_Facebook", has_fb),
            ("H3_TikTok", has_tt),
            ("Pinned_Comment_blockquote", has_pinned_bq),
        )
        if not ok_flag
    ]
    print(
        f"METADATA_LINT mode={'longform' if is_longform else 'shorts'} em_dashes={em} phonetic_leaks={phon} total_tags={len(tags)} "
        f"uppercase_tags={up_tags} forbidden_tags={forbidden} timelines={len(timelines)} "
        f"pinned_section={has_pinned} checklist_section={has_checklist} "
        f"textbook_tells={textbook_tells} publisher_contract_missing={parser_missing}"
    )
    return (
        em == 0
        and phon == 0
        and len(up_tags) == 0
        and len(forbidden) == 0
        and timeline_ok
        and has_pinned
        and has_checklist
        and len(textbook_tells) == 0
        and len(parser_missing) == 0
    )


def lint_kit_json(kit_path: Path) -> bool:
    """Validate Hubz Publisher `publishing/kit.json` contract for long-form & shorts kits."""
    raw = kit_path.read_text(encoding="utf-8")
    data = json.loads(raw)
    errors: list[str] = []

    em_count = len(re.findall(r"[\u2014\u2013]", raw))
    if em_count > 0:
        errors.append(f"em_or_en_dash={em_count}")

    pinned = str(data.get("pinnedComment") or "")
    if pinned.lstrip().startswith(">"):
        errors.append("pinnedComment_has_leading_blockquote_gt")

    if "youtubeDescription" in data and not str(data.get("youtubeCaption") or "").strip():
        errors.append("use_youtubeCaption_not_youtubeDescription")
    elif not str(data.get("youtubeCaption") or "").strip():
        errors.append("missing_youtubeCaption")

    kit_prose = "\n".join(
        str(data.get(k) or "")
        for k in ("youtubeCaption", "instagramCaption", "facebookCaption", "tiktokCaption", "pinnedComment")
    )
    kit_tells = find_textbook_tells(kit_prose)
    if kit_tells:
        errors.append(f"textbook_tells={kit_tells}")

    # YouTube Data API v3 total tag budget guard (matches local-social-publisher sanitizeYouTubeTags)
    raw_tags = data.get("youtubeTags") or []
    tags = [str(t).strip() for t in raw_tags if str(t).strip()]
    tag_budget = sum(len(t) for t in tags) + 2 * max(0, len(tags) - 1)
    if tag_budget > 480:
        errors.append(f"youtubeTags_budget={tag_budget}>480")

    # Multi-Bet thumbnailVariants check (required whenever Bet B/C files exist in publishing/)
    pub_dir = kit_path.parent
    has_multi_bet_files = any(
        (pub_dir / name).is_file()
        for name in ("thumbnail-bet-b.png", "bet_b.png", "thumbnail-bet-c.png", "bet_c.png")
    )
    tvs = data.get("thumbnailVariants")
    if has_multi_bet_files and (not isinstance(tvs, list) or len(tvs) < 2):
        errors.append("missing_thumbnailVariants_for_multi_bet_project")
    elif isinstance(tvs, list) and len(tvs) > 0:
        title_count = len(data.get("titleVariants") or [])
        for idx, item in enumerate(tvs):
            if not isinstance(item, dict):
                errors.append(f"thumbnailVariants[{idx}]_not_object")
                continue
            fname = str(item.get("file") or item.get("filename") or "").strip()
            for req_key in ("id", "label", "hook"):
                if not str(item.get(req_key) or "").strip():
                    errors.append(f"thumbnailVariants[{idx}]_missing_{req_key}")
            if not fname:
                errors.append(f"thumbnailVariants[{idx}]_missing_file")
            elif not (pub_dir / fname).is_file():
                errors.append(f"thumbnailVariants[{idx}]_file_not_found:{fname}")
            tidx = item.get("titleIndex")
            if not isinstance(tidx, int) or tidx < 0 or (title_count > 0 and tidx >= title_count):
                errors.append(f"thumbnailVariants[{idx}]_invalid_titleIndex:{tidx}")

    print(
        f"KIT_LINT file={kit_path.name} tags={len(tags)} tag_budget={tag_budget}/480 "
        f"thumbnail_variants={len(tvs) if isinstance(tvs, list) else 0} errors={errors}"
    )
    return len(errors) == 0


def lint_gate1_short(ep_dir: Path, tone: str = "casual", mode: str = "doc") -> bool:
    """Deterministic Gate 1 validator for Shorts 9:16 (script.txt + TREATMENT.md)."""
    errors: list[str] = []
    script_path = ep_dir / "script.txt"
    treat_path = ep_dir / "TREATMENT.md"

    if not script_path.is_file():
        errors.append("missing_script.txt")
    if not treat_path.is_file():
        errors.append("missing_TREATMENT.md")
    if errors:
        print(f"GATE1_SHORT_LINT dir={ep_dir.name} mode={mode} errors={errors}")
        return False

    script_raw = script_path.read_text(encoding="utf-8")
    treat_raw = treat_path.read_text(encoding="utf-8")
    cleaned_script = _strip_script_markup(script_raw)
    lines = [l.strip() for l in cleaned_script.splitlines() if l.strip()]
    words = re.findall(r"[A-Za-zÀ-ÿ0-9'-]+", cleaned_script)

    word_bounds = (180, 390) if mode == "story" else (190, 290)
    errors.extend(lint_script_text(script_raw, tone=tone, word_bounds=word_bounds))
    if re.search(r"[\u2014\u2013]| -- ", treat_raw):
        errors.append("treatment_has_forbidden_dash")

    # Mandatory DIRECTOR.md Section 3 checks
    if not re.search(r"candidate|kandidat|3\s+(struktur|sudut|opsi|angle)", treat_raw, re.I):
        errors.append("treatment_missing_candidate_structures")
    if not re.search(r"benchmark|learn\s*/\s*don'?t\s*take|adopsi\s*/\s*hindari", treat_raw, re.I):
        errors.append("treatment_missing_benchmark_section")
    if not re.search(r"one native move|native move|signature", treat_raw, re.I):
        errors.append("treatment_missing_one_native_move")
    if mode != "story" and not re.search(r"https?://", treat_raw):
        errors.append("treatment_missing_live_source_urls")
    if not re.search(r"spesifikasi\s+detail\s+visual", treat_raw, re.I):
        errors.append("treatment_missing_visual_detail_spec")
    if re.search(r"136-142\s*WPM|140-145\s*WPM|145-150\s*WPM", treat_raw, re.I):
        errors.append("treatment_wpm_not_shorts_130_136")

    # Count shot table rows (data rows in markdown table mentioning Act or S1/L1/Shot)
    shot_rows = [
        l for l in treat_raw.splitlines()
        if l.strip().startswith("|")
        and not re.match(r"^\|\s*[-:]+", l.strip())
        and not re.search(r"\|\s*(#|Lembaga|Act|Shot)\s*\|", l)
        and re.search(r"\b(Act\s*[1-5]|S\d+|L\d+|Shot\s*\d+)\b", l, re.I)
    ]
    if len(shot_rows) < 18:
        errors.append(f"treatment_shots={len(shot_rows)}<18")

    print(
        f"GATE1_SHORT_LINT dir={ep_dir.name} mode={mode} lines={len(lines)} words={len(words)} "
        f"shots={len(shot_rows)} errors={errors}"
    )
    return len(errors) == 0


def _extract_balanced(text: str, open_idx: int, open_ch: str, close_ch: str) -> tuple[str, int]:
    depth = 0
    for i in range(open_idx, len(text)):
        ch = text[i]
        if ch == open_ch:
            depth += 1
        elif ch == close_ch:
            depth -= 1
            if depth == 0:
                return text[open_idx : i + 1], i + 1
    return "", open_idx + 1


def _audit_char_spacing(combined: str) -> tuple[list[str], list[str]]:
    """Scan shot `chars: [ ... ]` arrays for horizontal head/hat-brim collision risks."""
    errors: list[str] = []
    warnings: list[str] = []
    pos_re = re.compile(r"\bpos\s*:\s*\[\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\]")
    pos_end_re = re.compile(r"\bposEnd\s*:\s*\[\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\]")
    hat_re = re.compile(r"\b(jokoBase|pak-joko)\b", re.I)

    for m in re.finditer(r"\bchars\s*:\s*\[", combined):
        arr_start = combined.find("[", m.start())
        arr_text, _ = _extract_balanced(combined, arr_start, "[", "]")
        if not arr_text:
            continue
        # Nearest preceding shot id for clear diagnostics
        pre = combined[max(0, m.start() - 600) : m.start()]
        ids = re.findall(r'\bid\s*:\s*["\']([^"\']+)["\']', pre)
        shot_id = ids[-1] if ids else f"offset_{m.start()}"

        # Parse top-level character objects inside chars: [ ... ]
        chars = []
        i = 1
        while i < len(arr_text) - 1:
            if arr_text[i] == "{":
                obj, nxt = _extract_balanced(arr_text, i, "{", "}")
                pm = pos_re.search(obj)
                if pm:
                    em = pos_end_re.search(obj)
                    x, y, z = float(pm.group(1)), float(pm.group(2)), float(pm.group(3))
                    ex, ey, ez = (float(em.group(1)), float(em.group(2)), float(em.group(3))) if em else (x, y, z)
                    chars.append({
                        "start": (x, y, z),
                        "end": (ex, ey, ez) if em else None,
                        "hat": bool(hat_re.search(obj)),
                    })
                i = nxt
            else:
                i += 1

        is_group = len(chars) >= 3
        for a_idx in range(len(chars)):
            for b_idx in range(a_idx + 1, len(chars)):
                ca, cb = chars[a_idx], chars[b_idx]
                has_hat = ca["hat"] or cb["hat"]
                phases = [("start", ca["start"], cb["start"])]
                if ca["end"] is not None or cb["end"] is not None:
                    phases.append(("end", ca["end"] or ca["start"], cb["end"] or cb["start"]))
                for phase, pa, pb in phases:
                    xa, _, za = pa
                    xb, _, zb = pb
                    if abs(za - zb) >= 0.45:
                        continue
                    dx = round(abs(xa - xb), 2)
                    err_thr = (0.70 if is_group else 0.85) if has_hat else (0.62 if is_group else 0.72)
                    warn_thr = (0.90 if is_group else 0.98) if has_hat else (0.76 if is_group else 0.82)
                    if dx < err_thr:
                        tag = "hat_brim_clip" if has_hat else "char_head_clip"
                        errors.append(f"{tag}({shot_id}:{phase} dx={dx}<{err_thr})")
                    elif dx < warn_thr:
                        tag = "tight_hat_spacing" if has_hat else "tight_char_spacing"
                        warnings.append(f"{tag}({shot_id}:{phase} dx={dx}<{warn_thr})")
    return errors, warnings


def audit_3d_src(src_dir: Path) -> bool:
    """Static 3D asset-craft & anti-primitive hygiene audit for episode Remotion TSX scenes."""
    shared_skip = {
        "Hubz3DWorlds.tsx",
        "HubzCharacter3D.tsx",
        "HubzV6Engine.tsx",
        "HubzCaptionID.tsx",
        "HubzInvestigationMoves.tsx",
        "HubzDataSketch.tsx",
        "HubzArchiveLoupe.tsx",
        "HubzEvidenceDesk.tsx",
        "HubzCrowdSim.tsx",
        "HubzMapDive3D.tsx",
        "HubzEnvironmentKit3D.tsx",
        "HubzOpuscar3DFX.tsx",
        "HubzRoomAmbience3D.tsx",
        "HubzStorySets3D.tsx",
        "HubzWhiteboardCard.tsx",
        "Root.tsx",
    }
    tsx_files = sorted(
        p for p in src_dir.glob("*.tsx")
        if p.name not in shared_skip
    )
    if not tsx_files:
        print(f"AUDIT_3D dir={src_dir} files=0 errors=['no_episode_tsx_found']")
        return False

    combined = "\n".join(p.read_text(encoding="utf-8", errors="ignore") for p in tsx_files)
    prim_re = re.compile(r"\b(?:BoxGeometry|CylinderGeometry|ConeGeometry|SphereGeometry|boxGeometry|cylinderGeometry|coneGeometry|sphereGeometry)\b")
    sculpt_re = re.compile(r"\b(?:ExtrudeGeometry|LatheGeometry|TubeGeometry|ShapeGeometry|extrudeGeometry|latheGeometry|tubeGeometry|shapeGeometry|BufferGeometry)\b")
    pbr_re = re.compile(r"\b(?:useProceduralPBRTextures|CanvasTexture|normalMap|roughnessMap|bumpMap)\b")
    ico_re = re.compile(r"\b(?:IcosahedronGeometry|icosahedronGeometry)\b")
    bg2d_re = re.compile(
        r"(?:useTexture|TextureLoader)[^\n;]{0,160}(?:bg_|backdrop|art/|/bg)[^\n;]{0,80}\.(?:jpg|jpeg|png|webp)",
        re.I,
    )

    prims = len(prim_re.findall(combined))
    sculpts = len(sculpt_re.findall(combined))
    pbrs = len(pbr_re.findall(combined))
    icos = len(ico_re.findall(combined))
    has_normals = "computeVertexNormals" in combined
    has_char = "HubzCharacter3D" in combined
    is_hybrid_25d = "PaperCutSprite3D" in combined or "LivingMultiplaneWorld25D" in combined

    errors: list[str] = []
    warnings: list[str] = []
    if prims >= 12 and sculpts == 0:
        errors.append(f"primitive_box_syndrome(primitives={prims},sculpted=0: add ExtrudeGeometry/LatheGeometry/TubeGeometry)")
    if prims >= 8 and pbrs == 0:
        errors.append(f"untextured_plastic_3d(primitives={prims},pbr_hooks=0: use useProceduralPBRTextures or CanvasTexture)")
    if icos > 0 and not has_normals:
        errors.append(f"flat_faceted_icosahedron(count={icos}: use indexed SphereGeometry + computeVertexNormals)")
    if has_char and not is_hybrid_25d and bg2d_re.search(combined):
        errors.append("2d_ai_backdrop_in_full_3d_parable(keep Full-3D Parable 100% native Three.js without 2D bg image planes)")
    if has_char:
        sp_err, sp_warn = _audit_char_spacing(combined)
        errors.extend(sp_err)
        warnings.extend(sp_warn)
    if has_char and re.search(r"table|meja|desk", combined, re.I):
        warnings.append("verify_tabletop_clearance_y<=0.88_and_dz>=0.55_on_calibration_stills")
    amb_vals = [float(v) for v in re.findall(r"<ambientLight[^>]*intensity=\{\s*([0-9.]+)\s*\}", combined)]
    if amb_vals and max(amb_vals) > 0.65:
        warnings.append(
            f"washed_out_ambient_light(max={max(amb_vals):.2f} > 0.65: lower ambient <= 0.35 day / <= 0.20 night for clear 3D light direction)"
        )
    if (prims >= 6 or has_char) and not re.search(
        r"\b(?:directionalLight|spotLight|WorldAtmosphere3D|RoomHemisphereBounce|WindowSunbeams3D|LampLightPool3D)\b",
        combined,
    ):
        errors.append(
            "missing_motivated_key_light(add directionalLight/spotLight/WorldAtmosphere3D for clear 3D light direction)"
        )
    if "HubzWhiteboardCard" in combined and re.search(r'\bkind\s*:\s*["\'](?:split|items)["\']', combined):
        errors.append(
            "static_whiteboard_lecture(replace split/items HubzWhiteboardCard with Opuscar HubzDataSketch.tsx or cinematic 3D action)"
        )
    if re.search(r"\b(?:stackBoardTex|xrayBoardTex|useWallSignTexture)\b", combined):
        errors.append(
            "disguised_3d_whiteboard(remove 3D wall signboards; use Opuscar HubzDataSketch.tsx for live hand-drawn graphs and pure cinematic 3D scenes)"
        )
    pm_count = len(re.findall(r'["\']point-map["\']', combined))
    if pm_count > 4:
        warnings.append(
            f"excessive_teacher_point_map(count={pm_count} > 4: replace lecturing poses with cinematic character actions and 3-5s camera cuts)"
        )
    cam_vecs = re.findall(
        r"camFrom\s*:\s*\[\s*([-+]?\d+(?:\.\d+)?)\s*,\s*([-+]?\d+(?:\.\d+)?)\s*,\s*([-+]?\d+(?:\.\d+)?)\s*\]",
        combined,
    )
    if len(cam_vecs) >= 8:
        wide_aerial = sum(
            1
            for x_s, y_s, z_s in cam_vecs
            if float(y_s) >= 4.5 or math.hypot(float(x_s), float(z_s)) >= 7.0
        )
        low_angle = sum(1 for _, y_s, _ in cam_vecs if float(y_s) <= 0.75)
        if wide_aerial == 0 or low_angle == 0:
            warnings.append(
                f"narrow_eye_level_camera_monotony(shots={len(cam_vecs)}, wide_aerial={wide_aerial}, low_angle={low_angle}: add >=2 wide/aerial y>=5m or z>=8m, >=2 low-angle y<=0.6m, and >=1 wide orbit using HubzEnvironmentKit3D)"
            )

    print(
        f"AUDIT_3D dir={src_dir.name} files={[p.name for p in tsx_files]} "
        f"primitives={prims} sculpted={sculpts} pbr_hooks={pbrs} "
        f"warnings={warnings} errors={errors}"
    )
    return len(errors) == 0


def main():
    ap = argparse.ArgumentParser(description="Hubz Story v6.2 pixel anomaly scanner & metadata linter")
    ap.add_argument("--video", help="Path to rendered final MP4")
    ap.add_argument("--metadata", help="Path to publishing/metadata.md")
    ap.add_argument("--kit", help="Path to publishing/kit.json (checks youtubeTags<=480 & thumbnailVariants)")
    ap.add_argument("--gate1-short", help="Path to Shorts episode dir (checks script.txt & TREATMENT.md before Gate 1)")
    ap.add_argument("--script", help="Path to any script.txt file for Gate 1 voice/diction/dash preflight")
    ap.add_argument("--tone", choices=["casual", "solemn"], default="casual", help="Register check mode (default casual)")
    ap.add_argument(
        "--mode",
        choices=["doc", "story"],
        default="doc",
        help="Short Gate 1 mode: doc (190-290w + live source URLs) or story (180-390w freeform fiction)",
    )
    ap.add_argument("--audit-3d", help="Path to episode remotion/src dir (checks 3D asset craft & PBR hygiene before calibration)")
    ap.add_argument(
        "--ignore-sec",
        default="",
        help="Optional comma-separated 0-based seconds to skip luma checks on intentional transitions (e.g. '7,14')",
    )
    args = ap.parse_args()

    if not args.video and not args.metadata and not args.kit and not args.gate1_short and not args.script and not args.audit_3d:
        ap.error("Provide --video, --metadata, --kit, --gate1-short, --script, and/or --audit-3d")

    ignore_secs = {int(s.strip()) for s in args.ignore_sec.split(",") if s.strip()}

    ok = True
    if args.video:
        ok = scan_video(Path(args.video), ignore_secs=ignore_secs) and ok
    if args.metadata:
        ok = lint_metadata(Path(args.metadata)) and ok
    if args.kit:
        ok = lint_kit_json(Path(args.kit)) and ok
    if args.gate1_short:
        ok = lint_gate1_short(Path(args.gate1_short), tone=args.tone, mode=args.mode) and ok
    if args.script:
        ok = lint_script_file(Path(args.script), tone=args.tone) and ok
    if args.audit_3d:
        ok = audit_3d_src(Path(args.audit_3d)) and ok

    if not ok:
        print("QC_CHECK_FAILED")
        sys.exit(1)
    print("QC_CHECK_PASS")


if __name__ == "__main__":
    main()
