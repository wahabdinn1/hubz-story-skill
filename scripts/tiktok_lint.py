#!/usr/bin/env python3
"""Deterministic TikTok metadata and REACH publish-config linter.

Usage:
  python tiktok_lint.py --metadata projects/<ep>/publishing/metadata.md [--script projects/<ep>/script.txt] [--keyword "kisah nabi yusuf"] [--ai-content]
  python tiktok_lint.py --caption tiktok_caption.txt [--script script.txt] [--keyword "..."]
"""

import argparse
import re
import sys
from pathlib import Path

FORBIDDEN_TAGS = {
    "#fyp",
    "#fypシ",
    "#foryou",
    "#foryoupage",
    "#viral",
    "#trending",
    "#reels",
    "#shorts",
    "#tiktok",
}

PHONETIC_LEAKS = [
    r"\bawloh\b",
    r"\bsholeh\b",
    r"\brosululloh\b",
    r"\bal-kuran\b",
    r"\binsyaawloh\b",
]


def extract_tiktok_block(md_text: str) -> str:
    m = re.search(r"(###\s+TikTok.*?)(?=\n###\s+|\n---|\Z)", md_text, re.S)
    return m.group(1).strip() if m else ""


def extract_caption_from_block(block: str) -> str:
    cm = re.search(r"```(?:text|markdown)?\n(.*?)\n```", block, re.S)
    if cm:
        return cm.group(1).strip()
    bm = re.search(r"-\s+\*\*Caption:\*\*\s*(.+)", block)
    return bm.group(1).strip() if bm else ""


def normalize_words(text: str) -> set[str]:
    no_apos = re.sub(r"['’`]", "", text.lower())
    clean = re.sub(r"[^a-z0-9\s]", " ", no_apos)
    return {w for w in clean.split() if len(w) >= 3}


def lint_tiktok(
    block: str,
    caption: str,
    script_text: str | None = None,
    primary_keyword: str | None = None,
    ai_content: bool = True,
    is_metadata_mode: bool = True,
) -> tuple[list[str], list[str], dict]:
    errors: list[str] = []
    warnings: list[str] = []

    if not caption:
        errors.append("Missing TikTok caption block (expected ```text ... ``` inside ### TikTok).")
        return errors, warnings, {}

    lines = [ln.strip() for ln in caption.splitlines() if ln.strip()]
    total_len = len(caption)

    # Extract hashtags and readable body text (before/without hashtags)
    tags = re.findall(r"#[A-Za-z0-9_]+", caption)
    body_text = re.sub(r"(?:^|\s)#[A-Za-z0-9_]+", "", caption).strip()
    body_text = re.sub(r"\s+", " ", body_text)
    body_len = len(body_text)
    line1 = lines[0] if lines else ""

    # 1. TikTok 2026 single-field compactness:
    #    - Feed shows ~80-100 chars before "... more" -> keep readable body <=110 chars (hard fail >145)
    #    - SEO sweet spot total (body + 3-5 hashtags) <=250 chars (hard fail >280)
    if body_len > 145:
        errors.append(f"Body text before hashtags too long ({body_len} chars > 145 max; TikTok shows ~80-100 chars before '... more').")
    elif body_len > 110:
        warnings.append(f"Body text is {body_len} chars (aim <=110 chars so the hook + keyword stay visible before '... more').")

    if total_len > 280:
        errors.append(f"Total TikTok description (including hashtags) is {total_len} chars > 280 hard max (keep <=250 chars; move extra context/CTA to Pinned comment).")
    elif total_len > 250:
        warnings.append(f"Total TikTok description is {total_len} chars (sweet spot <=250 chars including hashtags).")

    # 2. Hashtags: 3-5 niche lowercase tags (TikTok hard cap is 5), zero generic #fyp/#viral
    if not (3 <= len(tags) <= 5):
        errors.append(f"Hashtag count is {len(tags)} (must be 3-5 niche hashtags; TikTok hard cap is 5).")
    upper_tags = [t for t in tags if t != t.lower()]
    if upper_tags:
        errors.append(f"Uppercase hashtags found (must be all-lowercase): {upper_tags}")
    bad_tags = [t for t in tags if t.lower() in FORBIDDEN_TAGS]
    if bad_tags:
        errors.append(f"Forbidden generic hashtags found: {bad_tags}")

    # 3. Copy hygiene: zero em-dashes and zero TTS phonetic leaks
    check_text = block if is_metadata_mode else caption
    if "\u2014" in check_text:
        errors.append(f"Found {check_text.count(chr(0x2014))} em-dash character(s) (U+2014); replace cleanly.")
    for pat in PHONETIC_LEAKS:
        if re.search(pat, check_text, re.I):
            errors.append(f"Found TTS phonetic leak matching {pat} in visual TikTok copy.")

    # 4. Primary keyword lead-loading & Triple Mention check
    if primary_keyword:
        kw_low = re.sub(r"['’`]", "", primary_keyword.strip().lower())
        body_low = re.sub(r"['’`]", "", body_text.lower())
        kw_pos = body_low.find(kw_low)
        if kw_pos == -1:
            kw_words = normalize_words(kw_low)
            b_words = normalize_words(body_low[:90])
            overlap = len(kw_words & b_words) / max(1, len(kw_words))
            if overlap < 0.75:
                errors.append(f"Primary keyword '{primary_keyword}' not lead-loaded in first 80-90 chars.")
            else:
                warnings.append(f"Primary keyword '{primary_keyword}' matched by tokens ({overlap:.0%}) rather than exact phrase.")
        elif kw_pos > 45:
            warnings.append(f"Primary keyword '{primary_keyword}' starts at char {kw_pos} (lead-load within first 45 chars).")

        if script_text:
            sc_words = normalize_words(script_text)
            kw_words = normalize_words(kw_low)
            sc_overlap = len(kw_words & sc_words) / max(1, len(kw_words))
            if sc_overlap < 0.75:
                warnings.append(
                    f"Triple-mention gap: primary keyword '{primary_keyword}' only {sc_overlap:.0%} present in script.txt."
                )

    # 5. REACH config & truthful AI disclosure checks (when linting metadata.md block)
    if is_metadata_mode:
        low_block = block.lower()
        if "public" not in low_block:
            errors.append("Missing Privacy: Public setting in Publish config (REACH).")
        for setting in ["comments", "duet", "stitch"]:
            if setting not in low_block:
                errors.append(f"Missing reach lever '{setting}' in Publish config (REACH).")
        if "9:16" not in low_block and "thumbnail-9x16" not in low_block and "cover" not in low_block:
            errors.append("Missing 9:16 cover frame direction in TikTok section.")
        if "pinned comment" not in low_block:
            errors.append("Missing TikTok-specific 'Pinned comment' (second-caption SEO prompt) in ### TikTok section.")
        if ai_content:
            has_none_disc = bool(re.search(r"disclosure:\s*`?none\b", low_block))
            has_ai_disc = bool(re.search(r"(aigc|ai-generated|ai-assisted|label ai|ai label:\s*on)", low_block))
            if has_none_disc or not has_ai_disc:
                errors.append(
                    "AI Disclosure violation: project uses AI visuals/VO, so Disclosure cannot be 'None'. "
                    "Set truthful 'AI-generated / AIGC label: ON (ilustrasi & VO AI)'."
                )

    stats = {
        "body_chars": body_len,
        "total_chars": total_len,
        "hashtag_count": len(tags),
        "hashtags": tags,
    }
    return errors, warnings, stats


def main() -> int:
    ap = argparse.ArgumentParser(description="Lint TikTok metadata block against REACH & SEO standards.")
    ap.add_argument("--metadata", type=Path, help="Path to publishing/metadata.md containing ### TikTok")
    ap.add_argument("--caption", type=Path, help="Path to standalone TikTok caption text file")
    ap.add_argument("--script", type=Path, help="Optional path to script.txt for triple-mention check")
    ap.add_argument("--keyword", type=str, help="Primary TikTok search keyword phrase to verify")
    ap.add_argument(
        "--non-ai",
        action="store_true",
        help="Set only if video has ZERO AI visuals and ZERO AI voiceover (allows Disclosure: None)",
    )
    args = ap.parse_args()

    if not args.metadata and not args.caption:
        ap.error("Provide either --metadata or --caption.")

    script_text = args.script.read_text(encoding="utf-8") if args.script and args.script.exists() else None

    if args.metadata:
        md = args.metadata.read_text(encoding="utf-8")
        block = extract_tiktok_block(md)
        if not block:
            print(f"TIKTOK_LINT_FAIL: No '### TikTok' section found in {args.metadata}")
            return 1
        caption = extract_caption_from_block(block)
        is_meta = True
    else:
        caption = args.caption.read_text(encoding="utf-8").strip()
        block = caption
        is_meta = False

    errors, warnings, stats = lint_tiktok(
        block=block,
        caption=caption,
        script_text=script_text,
        primary_keyword=args.keyword,
        ai_content=not args.non_ai,
        is_metadata_mode=is_meta,
    )

    print(
        f"STATS: body={stats.get('body_chars', 0)} chars | total={stats.get('total_chars', 0)} chars "
        f"| hashtags={stats.get('hashtag_count', 0)} {stats.get('hashtags', [])}"
    )
    for w in warnings:
        print(f"WARN: {w}")
    for e in errors:
        print(f"ERROR: {e}")

    if errors:
        print(f"TIKTOK_LINT_FAIL ({len(errors)} error(s), {len(warnings)} warning(s))")
        return 1
    print(f"TIKTOK_LINT_PASS (0 errors, {len(warnings)} warning(s))")
    return 0


if __name__ == "__main__":
    sys.exit(main())
