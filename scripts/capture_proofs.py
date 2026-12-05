#!/usr/bin/env python3
"""Portable ProofClipCard webpage screenshotter via Chrome --headless=new.

Extracts verified primary-source URLs from an Obsidian long-form .md YAML frontmatter
or accepts explicit slug=url pairs, captures 1280x1400 PNGs with a clean temp profile,
and crops readable 1280x840 proof cards ready for Remotion ProofClipCard.tsx.
"""

from __future__ import annotations

import argparse
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.parse
from pathlib import Path


def find_chrome(override: str = "") -> Path | None:
    if override:
        p = Path(override).expanduser()
        return p if p.is_file() else None
    for name in ("chrome", "google-chrome", "chromium", "chromium-browser"):
        found = shutil.which(name)
        if found:
            return Path(found)
    for cand in [
        Path(r"C:\Program Files\Google\Chrome\Application\chrome.exe"),
        Path(r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"),
        Path("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"),
    ]:
        if cand.is_file():
            return cand
    return None


def slug_from_url(url: str, idx: int) -> str:
    parsed = urllib.parse.urlparse(url)
    host = parsed.netloc.lower().replace("www.", "")
    base = host.split(".")[0] if host else f"source{idx}"
    if "pubmed" in host:
        parts = [p for p in parsed.path.split("/") if p.isdigit()]
        return f"pubmed_{parts[0]}" if parts else f"pubmed_{idx}"
    if "kemkes" in host:
        return "kemkes_ski"
    if "who.int" in host:
        tail = [p for p in parsed.path.split("/") if p][-1:]
        return f"who_{re.sub(r'[^a-z0-9]+', '_', tail[0].lower()).strip('_')}" if tail else f"who_{idx}"
    return re.sub(r"[^a-z0-9]+", "_", f"{base}_{idx}").strip("_")


def extract_yaml_urls(md_path: Path) -> list[tuple[str, str]]:
    text = md_path.read_text(encoding="utf-8")
    head = text.split("## 1.", 1)[0]
    urls = re.findall(r"https?://[^\s\"')>]+", head)
    seen: set[str] = set()
    targets: list[tuple[str, str]] = []
    for i, u in enumerate(urls, 1):
        clean = u.rstrip(".,;")
        if clean in seen:
            continue
        seen.add(clean)
        targets.append((slug_from_url(clean, i), clean))
    return targets


def parse_crop_box(spec: str) -> tuple[int, int, int, int]:
    parts = [int(x.strip()) for x in spec.split(",")]
    if len(parts) != 4:
        raise ValueError("Crop box must have 4 integers: x0,y0,x1,y1")
    return parts[0], parts[1], parts[2], parts[3]


def main() -> int:
    parser = argparse.ArgumentParser(description="Capture primary-source ProofClipCard screenshots via Chrome headless")
    parser.add_argument("--md", help="Path to Obsidian long-form .md file (auto-extracts YAML source URLs)")
    parser.add_argument("--url", action="append", default=[], help="Explicit target in 'slug=https://...' format (repeatable)")
    parser.add_argument("--out-dir", required=True, help="Output directory (e.g. projects/longform/<ep>/remotion/public/proofs)")
    parser.add_argument("--chrome", default="", help="Optional explicit path to chrome executable")
    parser.add_argument("--window", default="1280,1400", help="Browser viewport W,H (default 1280,1400)")
    parser.add_argument("--crop", default="0,100,1280,940", help="Crop box x0,y0,x1,y1 (default 0,100,1280,940)")
    parser.add_argument("--timeout", type=int, default=45, help="Per-page capture timeout in seconds")
    parser.add_argument("--dry-run", action="store_true", help="Print resolved targets and exit without launching Chrome")
    args = parser.parse_args()

    targets: list[tuple[str, str]] = []
    if args.md:
        md_path = Path(args.md).expanduser().resolve()
        if not md_path.is_file():
            print(f"ERROR: Markdown file not found: {md_path}", file=sys.stderr)
            return 2
        targets.extend(extract_yaml_urls(md_path))
    for item in args.url:
        if "=" not in item:
            print(f"ERROR: --url must use 'slug=https://...' format, got: {item}", file=sys.stderr)
            return 2
        slug, url = item.split("=", 1)
        targets.append((re.sub(r"[^a-z0-9_]+", "_", slug.strip().lower()).strip("_"), url.strip()))

    if not targets:
        print("ERROR: No URLs found. Pass --md <file.md> or --url slug=https://...", file=sys.stderr)
        return 2

    chrome = find_chrome(args.chrome)
    if args.dry_run:
        print(f"CHROME={chrome or 'MISSING'} | TARGETS={len(targets)} | OUT={args.out_dir}")
        for slug, url in targets:
            print(f"  proof_{slug}.png <- {url}")
        return 0

    if not chrome:
        print("ERROR: Google Chrome not found. Install Chrome or pass --chrome <path>.", file=sys.stderr)
        return 2

    try:
        from PIL import Image
    except ImportError:
        print("ERROR: Pillow is required for cropping (pip install pillow).", file=sys.stderr)
        return 2

    box = parse_crop_box(args.crop)
    out_dir = Path(args.out_dir).expanduser().resolve()
    out_dir.mkdir(parents=True, exist_ok=True)

    ok_count = 0
    for slug, url in targets:
        raw_dst = out_dir / f"raw_{slug}.png"
        crop_dst = out_dir / f"proof_{slug}.png"
        tmp_profile = Path(tempfile.mkdtemp(prefix="hubz_proof_chrome_"))
        try:
            print(f"[SHOT] proof_{slug}.png <- {url}", flush=True)
            cmd = [
                str(chrome),
                "--headless=new",
                "--disable-gpu",
                "--no-sandbox",
                "--hide-scrollbars",
                f"--user-data-dir={tmp_profile}",
                f"--window-size={args.window}",
                f"--screenshot={raw_dst}",
                url,
            ]
            res = subprocess.run(cmd, capture_output=True, text=True, timeout=args.timeout)
            if raw_dst.is_file() and raw_dst.stat().st_size > 15_000:
                im = Image.open(raw_dst).convert("RGB")
                w, h = im.size
                x0, y0, x1, y1 = box
                crop = im.crop((min(x0, w - 10), min(y0, h - 10), min(x1, w), min(y1, h)))
                crop.save(crop_dst)
                ok_count += 1
                print(f"  [OK] {crop_dst.name}: {crop.size} ({crop_dst.stat().st_size // 1024} KB)", flush=True)
            else:
                print(f"  [WARN] {slug} failed rc={res.returncode} err={(res.stderr or '')[:160]}", flush=True)
        except Exception as exc:
            print(f"  [WARN] {slug} exception: {exc}", flush=True)
        finally:
            shutil.rmtree(tmp_profile, ignore_errors=True)

    print(f"CAPTURE_PROOFS_DONE: {ok_count}/{len(targets)} succeeded -> {out_dir}")
    return 0 if ok_count == len(targets) else 1


if __name__ == "__main__":
    raise SystemExit(main())
