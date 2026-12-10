#!/usr/bin/env python3
"""Portable Hubz Story v6 Facebook Reels caption generator and validator.

Supports Season 2 (`--mode season2`, default: History & Science) and Season 1 (`--mode season1`).
Enforces exact YouTube=Facebook Line 1 parity, concrete hook shape, compact 1-2 sentence body
(<=200 chars), 0 external URLs in body (YouTube URL placed strictly in Pinned Comment), and 0 em-dashes.
"""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

BANNED_OPENERS = (
    r"^kisah\s+nabi\b",
    r"^cerita\s+nabi\b",
    r"^sejarah\s+(singkat|lengkap)\b",
    r"^penjelasan\s+(singkat|lengkap)\b",
    r"^fakta\s+(menarik|unik)\b",
    r"^pernahkah\s+kamu\s+bertanya\b",
)

DILEMMA_RE = re.compile(r"\bkalau\s+kamu\b.*\b(atau|\?)", re.I)
CURIOSITY_Q_RE = re.compile(r"^(kenapa|mengapa|bagaimana|apa\s+yang)\b.*\?", re.I)
PROPHET_NAME_RE = re.compile(
    r"\b(nabi|adam|idris|nuh|hud|saleh|shalih|ibrahim|luth|ismail|ishaq|yaqub|"
    r"yusuf|ayyub|syuaib|syu'aib|musa|harun|dzulkifli|daud|sulaiman|ilyas|"
    r"ilyasa|yunus|zakaria|yahya|isa|muhammad|iblis)\b",
    re.I,
)
URL_RE = re.compile(r"https?://\S+|www\.\S+", re.I)
HASHTAG_RE = re.compile(r"(?:^|\s)#[A-Za-z0-9_]+")
PHONETIC_LEAK_RE = re.compile(r"\b(awloh|rosululloh|sholat|sholeh|al-kuran)\b", re.I)


def classify_hook(line1: str, mode: str = "season2") -> tuple[str, list[str]]:
    errors: list[str] = []
    clean = line1.strip()
    if not clean:
        return "empty", ["Baris 1 (judul/hook) kosong."]

    for pat in BANNED_OPENERS:
        if re.search(pat, clean, re.I):
            errors.append(f"Baris 1 memakai pola pembuka generik terlarang: {clean!r}")

    if mode in ("season1", "islamic") and not PROPHET_NAME_RE.search(clean):
        errors.append("Mode islamic/season1 mewajibkan nama tokoh/nabi di baris 1.")

    if DILEMMA_RE.search(clean):
        hook_type = "dilemma_2nd_person"
    elif CURIOSITY_Q_RE.search(clean):
        hook_type = "curiosity_question"
    elif mode in ("season2", "sejarah", "sains") and (clean.endswith("?") or (clean.endswith("!") and re.search(r"\d", clean))):
        hook_type = "conflict_curiosity_hook"
    else:
        hook_type = "unclassified"
        errors.append(
            "Baris 1 harus memakai pola Dilema Orang Kedua ('Kalau kamu..., A atau B?'), "
            "Pertanyaan Rasa Penasaran ('Kenapa/Bagaimana/Apa yang...?'), "
            "atau judul konflik/angka yang diakhiri '?' / '!'."
        )
    return hook_type, errors


def build_caption(title: str, body: str, question: str, teaser: str = "", series_label: str = "") -> str:
    header = title.strip()
    if series_label.strip():
        header = f"{header}\n{series_label.strip()}"
    blocks = [header, body.strip(), question.strip()]
    if teaser.strip():
        blocks.append(teaser.strip())
    return "\n\n".join(blocks) + "\n"


def validate_caption(
    caption: str,
    yt_title: str | None = None,
    mode: str = "season2",
    max_hashtags: int = 0,
) -> tuple[str, list[str], list[str]]:
    errors: list[str] = []
    warnings: list[str] = []

    lines = [ln.rstrip() for ln in caption.strip().splitlines()]
    if not lines:
        return "empty", ["Caption kosong."], warnings

    line1 = lines[0].strip()
    if yt_title is not None and line1 != yt_title.strip():
        errors.append(f"Baris 1 caption ({line1!r}) tidak persis sama dengan judul YouTube ({yt_title.strip()!r}).")

    hook_type, hook_errs = classify_hook(line1, mode=mode)
    errors.extend(hook_errs)

    if "\u2014" in caption:
        errors.append("Caption mengandung em-dash (U+2014); ganti dengan tanda baca biasa.")
    if URL_RE.search(caption):
        errors.append("Ditemukan URL eksternal di body caption Facebook. Pindahkan link YouTube ke Pinned Comment.")
    tags = HASHTAG_RE.findall(caption)
    if len(tags) > max_hashtags:
        errors.append(f"Terlalu banyak hashtag di body Facebook ({len(tags)} > {max_hashtags}).")
    phon = PHONETIC_LEAK_RE.findall(caption)
    if phon:
        errors.append(f"Ditemukan ejaan fonetik di caption: {phon}")

    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", caption.strip()) if p.strip()]
    if len(paragraphs) < 3:
        errors.append(f"Struktur caption kurang lengkap ({len(paragraphs)} blok; minimal 3 blok: Judul, Fakta, Pertanyaan).")
    else:
        body_para = paragraphs[1]
        question_para = paragraphs[2]
        sentences = [
            s for s in re.split(r"(?<!\bQS\.)(?<!\bHR\.)(?<!\bNo\.)(?<=[.!?])\s+", body_para) if s.strip()
        ]
        if not (1 <= len(sentences) <= 2):
            warnings.append(f"Paragraf isi memiliki {len(sentences)} kalimat (target ringkas: 1-2 kalimat padat).")
        if len(body_para) > 200:
            warnings.append(f"Paragraf isi cukup panjang ({len(body_para)} karakter > 200); pertimbangkan ringkas.")
        if "?" not in question_para:
            errors.append("Blok pertanyaan komentar harus mengandung tanda tanya ('?').")

    if len(line1) > 95:
        warnings.append(f"Baris 1 cukup panjang ({len(line1)} karakter); pertimbangkan <= 85 karakter.")

    return hook_type, errors, warnings


def main() -> int:
    ap = argparse.ArgumentParser(description="Generate or validate Hubz Story Facebook Reels captions")
    ap.add_argument("--mode", choices=["sejarah", "sains", "islamic", "season2", "season1"], default="sejarah")
    ap.add_argument("--check", type=Path, default=None)
    ap.add_argument("--yt-title", type=str, default=None)
    ap.add_argument("--title", type=str, default=None)
    ap.add_argument("--series-label", type=str, default="", help="Deprecated optional line 2 label (leave empty for Reels)")
    ap.add_argument("--body", type=str, default=None, help="1 concise grounded sentence (<=200 chars)")
    ap.add_argument("--question", type=str, default=None)
    ap.add_argument("--teaser", type=str, default="")
    ap.add_argument("--yt-url", type=str, default="", help="YouTube URL placed strictly in Pinned Comment")
    ap.add_argument("--yt-handle", type=str, default="", help="Optional YouTube channel handle (e.g. '@yourchannel')")
    ap.add_argument("--max-hashtags", type=int, default=0)
    ap.add_argument("--out", type=Path, default=None)
    args = ap.parse_args()

    if args.check:
        if not args.check.exists():
            print(f"ERROR: Caption file not found: {args.check}", file=sys.stderr)
            return 1
        caption = args.check.read_text(encoding="utf-8")
        yt_title = args.yt_title
    else:
        missing = [k for k in ("title", "body", "question") if not getattr(args, k)]
        if missing:
            ap.error(f"Provide --check <file> OR generation flags: missing {missing}")
        caption = build_caption(args.title, args.body, args.question, args.teaser, args.series_label)
        yt_title = args.yt_title or args.title

    hook_type, errors, warnings = validate_caption(caption, yt_title=yt_title, mode=args.mode, max_hashtags=args.max_hashtags)

    if not args.check:
        if args.out:
            args.out.parent.mkdir(parents=True, exist_ok=True)
            args.out.write_text(caption, encoding="utf-8")
        print("--- FACEBOOK REELS CAPTION ---")
        print(caption.rstrip())
        if args.yt_url.strip():
            print("\n--- PINNED COMMENT (LINK YOUTUBE DI SINI, BUKAN DI BODY) ---")
            label = f"YouTube {args.yt_handle.strip()}" if args.yt_handle.strip() else "YouTube"
            print(f"Tonton versi penuh di {label}: {args.yt_url.strip()}")
        print("")

    print(f"FB_CAPTION_CHECK mode={args.mode} hook_type={hook_type} errors={len(errors)} warnings={len(warnings)}")
    for w in warnings:
        print(f"  WARN: {w}")
    for e in errors:
        print(f"  ERR:  {e}", file=sys.stderr)
    if errors:
        print("FB_CAPTION_FAILED")
        return 1
    print("FB_CAPTION_PASS")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
