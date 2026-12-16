#!/usr/bin/env python3
"""Extract TTS-ready script.txt from a Hubz Story long-form Obsidian .md file and run pre-TTS QA checks."""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

_SCRIPT_DIR = str(Path(__file__).resolve().parent)
if _SCRIPT_DIR not in sys.path:
    sys.path.insert(0, _SCRIPT_DIR)

try:
    from qc_pixel_scan import find_forced_slang, find_solemn_slang, find_textbook_tells
except ImportError:  # pragma: no cover - standalone fallback
    find_textbook_tells = None  # type: ignore[assignment]
    find_forced_slang = None  # type: ignore[assignment]
    find_solemn_slang = None  # type: ignore[assignment]

STIFF_PATTERN = re.compile(
    r"\b("
    r"Poin pertama|Poin kedua|Poin ketiga|Poin keempat|"
    r"Secara fisiologis|berkaitan dengan|sehingga|namun|merupakan|"
    r"yakni|yaitu|oleh karena itu|hal ini disebabkan|berdasarkan penelitian|"
    r"diperoleh|tercatat sebesar|siapa tahu jawabanmu|Sampai jumpa di"
    r")\b",
    re.IGNORECASE,
)

SPOKEN_LINE_RE = re.compile(r"^(\d+)\.\s+`(Host|Aji|Pak\s+Joko|Pria2|Petugas|Wanita|Cindy|Sari|Ibu):`\s+(.+)$", re.IGNORECASE)
FEMALE_SPEAKERS = {"wanita", "cindy", "sari", "ibu"}
CHAPTER_RE = re.compile(r"^###\s+`(\d{2}:\d{2})`", re.MULTILINE)


def parse_and_validate(
    md_path: Path,
    allow_stiff: bool = False,
    min_words: int = 1350,
    max_words: int = 2650,
    min_wanita: int = 4,
    solo: bool = False,
    tone: str = "casual",
) -> tuple[list[str], list[str], dict]:
    raw = md_path.read_bytes()
    errors: list[str] = []

    if raw.startswith(b"\xef\xbb\xbf"):
        errors.append("File has a UTF-8 BOM (rewrite as plain UTF-8).")

    text = raw.decode("utf-8")
    dash_count = text.count("\u2014") + text.count("\u2013") + text.count(" -- ")
    if dash_count:
        errors.append(f"Found {dash_count} forbidden em/en/double-hyphen dash(es).")

    if "## 2." not in text or "## 3." not in text:
        errors.append("Missing required sections '## 2.' and/or '## 3.' in Obsidian script.")
        return [], errors, {}

    sec1 = text.split("## 2.", 1)[0]
    sec3 = text.split("## 3.", 1)[1]

    if not re.search(r"^>\s+\S", sec1, flags=re.MULTILINE):
        errors.append("Missing column-0 Pinned Comment blockquote ('> ...') in Section 1.")

    chapters = CHAPTER_RE.findall(sec3)
    if len(chapters) < 6:
        errors.append(f"Expected 6-16 chapters in Section 3, found {len(chapters)}.")
    elif chapters[0] != "00:00":
        errors.append(f"First chapter must start at 00:00, found {chapters[0]}.")

    extracted: list[str] = []
    numbers: list[int] = []
    host_count = 0
    wanita_count = 0
    word_count = 0

    for raw_line in sec3.splitlines():
        m = SPOKEN_LINE_RE.match(raw_line.strip())
        if not m:
            continue
        idx = int(m.group(1))
        speaker = m.group(2).strip()
        spoken = m.group(3).strip()
        numbers.append(idx)
        if speaker.lower() in FEMALE_SPEAKERS:
            wanita_count += 1
        else:
            host_count += 1
        word_count += len(spoken.split())
        extracted.append(f"{speaker}: {spoken}")

        if re.search(r"\d", spoken):
            errors.append(f"Line {idx} contains raw digit(s) in spoken text: {spoken[:70]}")
        if not allow_stiff:
            hits = STIFF_PATTERN.findall(spoken)
            if find_textbook_tells is not None:
                hits = sorted({h.lower() for h in hits} | set(find_textbook_tells(spoken)))
            if hits:
                errors.append(f"Line {idx} contains stiff essay phrase(s) {hits}: {spoken[:70]}")
            if find_forced_slang is not None:
                forced_hits = find_forced_slang(spoken)
                if forced_hits:
                    errors.append(f"Line {idx} contains forced slang {forced_hits}: {spoken[:70]}")
            if tone == "solemn" and find_solemn_slang is not None:
                solemn_hits = find_solemn_slang(spoken)
                if solemn_hits:
                    errors.append(f"Line {idx} contains casual slang on solemn track {solemn_hits}: {spoken[:70]}")

    if not numbers:
        errors.append("No numbered spoken lines ('1. `Host:` ...') found in Section 3.")
    elif numbers != list(range(1, len(numbers) + 1)):
        errors.append(f"Spoken line numbering is not sequential 1..{len(numbers)}.")

    if word_count < min_words or word_count > max_words:
        errors.append(f"Spoken word count {word_count} is outside target {min_words:,}-{max_words:,} words.")

    if not solo and wanita_count < min_wanita:
        errors.append(f"Duet script has only {wanita_count} Wanita: line(s); target >= {min_wanita} across 4-5 scenes (use --solo to skip).")

    stats = {
        "lines": len(extracted),
        "host_lines": host_count,
        "wanita_lines": wanita_count,
        "words": word_count,
        "chapters": len(chapters),
    }
    return extracted, errors, stats


def main() -> int:
    parser = argparse.ArgumentParser(description="Extract and lint Hubz long-form script.txt from Obsidian .md")
    parser.add_argument("--md", required=True, help="Path to Obsidian long-form .md file")
    parser.add_argument("--out", help="Optional destination path for TTS-ready script.txt")
    parser.add_argument("--check-only", action="store_true", help="Run QA checks without writing script.txt")
    parser.add_argument("--allow-stiff", action="store_true", help="Skip stiff essay phrase warnings")
    parser.add_argument("--min-words", type=int, default=1350, help="Minimum spoken words (default 1350 for 11-13 min @ 122-134 WPM)")
    parser.add_argument("--max-words", type=int, default=2650, help="Maximum spoken words (default 2650 covering 10-18 min scripts)")
    parser.add_argument("--min-wanita", type=int, default=4, help="Minimum female dialogue lines in duet scripts (default 4)")
    parser.add_argument("--solo", action="store_true", help="Allow solo narrator scripts (skip Wanita: minimum check)")
    parser.add_argument("--tone", choices=["casual", "solemn"], default="casual", help="Register check mode (default casual)")
    args = parser.parse_args()

    md_path = Path(args.md).expanduser().resolve()
    if not md_path.is_file():
        print(f"ERROR: File not found: {md_path}", file=sys.stderr)
        return 2

    extracted, errors, stats = parse_and_validate(
        md_path,
        allow_stiff=args.allow_stiff,
        min_words=args.min_words,
        max_words=args.max_words,
        min_wanita=args.min_wanita,
        solo=args.solo,
        tone=args.tone,
    )
    if errors:
        print(f"LONGFORM_EXTRACT_FAIL: {md_path.name} ({len(errors)} issue(s))", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    if args.out and not args.check_only:
        out_path = Path(args.out).expanduser().resolve()
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text("\n".join(extracted) + "\n", encoding="utf-8")
        print(f"Wrote {stats['lines']} lines ({stats['words']} words) -> {out_path}")

    print(
        f"LONGFORM_EXTRACT_PASS: {md_path.name} | "
        f"{stats['lines']}L ({stats['host_lines']}H/{stats['wanita_lines']}W) | "
        f"{stats['words']} words | {stats['chapters']} chapters"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
