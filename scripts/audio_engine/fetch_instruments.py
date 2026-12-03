#!/usr/bin/env python3
"""Windows-native sample library fetcher for B6+ v5 Cinema audio_engine (MIT).

Downloads and SHA-256 verifies CC0/CC-BY real-instrument FLAC sample packs from
lemomo-ai/lemo-opuscar's `assets` release into `scripts/audio_engine/instruments/`.

Usage:
  python fetch_instruments.py vsco2ce          # Orchestra strings, woodwinds, brass, timpani (395 MB)
  python fetch_instruments.py vcsl             # Concert harp, chimes, frame drums, ocarina (271 MB)
  python fetch_instruments.py vsco2ce vcsl     # Recommended core pair for Islamic storytelling
  python fetch_instruments.py all              # All 5 packs (~1.4 GB)
"""
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tarfile
import time
import urllib.error
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
ASSETS_JSON = HERE / "assets.json"
INSTRUMENTS_DIR = HERE / "instruments"
VALID_LIBS = ("vsco2ce", "vcsl", "salamander", "freepats", "karoryfer")


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def download(url: str, tmp: Path, size: int) -> None:
    have = lambda: tmp.stat().st_size if tmp.exists() else 0
    if have() > size:
        tmp.unlink()
    if have() == size:
        return
    resume_note = f", resuming at {have() / 1e6:.0f} MB" if have() else ""
    print(f"[FETCH] {os.path.basename(url)} ({size / 1e6:.0f} MB{resume_note})", flush=True)
    if shutil.which("curl"):
        r = subprocess.run(
            ["curl", "-L", "--fail", "--retry", "3", "--retry-delay", "2", "--connect-timeout", "20", "-C", "-", "-#", "-o", str(tmp), url]
        )
        if r.returncode != 0:
            raise RuntimeError(f"curl failed with exit {r.returncode} for {url}")
        return
    fails = 0
    while have() < size:
        req = urllib.request.Request(url, headers={"Range": f"bytes={have()}-"} if have() else {})
        try:
            resp = urllib.request.urlopen(req, timeout=60)
        except urllib.error.HTTPError as e:
            fails += 1
            if e.code < 500 or fails > 3:
                raise
            time.sleep(2 * fails)
            continue
        with resp:
            append = have() > 0 and resp.status == 206
            with tmp.open("ab" if append else "wb") as f:
                while chunk := resp.read(1 << 20):
                    f.write(chunk)


def extract_pack(tmp: Path) -> None:
    """Unpack tar archive, stripping `core/audio/instruments/` prefix directly into INSTRUMENTS_DIR."""
    INSTRUMENTS_DIR.mkdir(parents=True, exist_ok=True)
    prefix = "core/audio/instruments/"
    with tarfile.open(tmp) as tf:
        for m in tf.getmembers():
            norm = m.name.replace("\\", "/").lstrip("./")
            if not norm.startswith(prefix):
                continue
            rel = norm[len(prefix):]
            if not rel or ".." in Path(rel).parts:
                continue
            dest = (INSTRUMENTS_DIR / rel).resolve()
            if not str(dest).startswith(str(INSTRUMENTS_DIR.resolve())):
                raise RuntimeError(f"Unsafe tar entry: {m.name}")
            if m.isdir():
                dest.mkdir(parents=True, exist_ok=True)
            elif m.isfile():
                dest.parent.mkdir(parents=True, exist_ok=True)
                src = tf.extractfile(m)
                if src is not None:
                    with dest.open("wb") as out_f:
                        shutil.copyfileobj(src, out_f)


def fetch_libs(libs: list[str]) -> int:
    man = json.loads(ASSETS_JSON.read_text(encoding="utf-8"))
    stage = HERE / ".release"
    stage.mkdir(parents=True, exist_ok=True)
    for lib in libs:
        pack_key = f"instruments-{lib}"
        if pack_key not in man["packs"]:
            print(f"ERROR: unknown pack {pack_key}", file=sys.stderr)
            return 1
        p = man["packs"][pack_key]
        tmp = stage / (p["file"] + ".download")
        url = f"https://github.com/{man['repo']}/releases/download/{man['tag']}/{p['file']}"
        download(url, tmp, p["size"])
        if sha256(tmp) != p["sha256"]:
            tmp.unlink(missing_ok=True)
            raise RuntimeError(f"SHA-256 mismatch for {pack_key}")
        print(f"[EXTRACT] {pack_key} -> {INSTRUMENTS_DIR}", flush=True)
        extract_pack(tmp)
        tmp.unlink(missing_ok=True)
        print(f"[OK] {pack_key}", flush=True)
    try:
        stage.rmdir()
    except OSError:
        pass
    return 0


def main() -> int:
    args = sys.argv[1:]
    if not args:
        print(f"Usage: python fetch_instruments.py <{'|'.join(VALID_LIBS)}|all>")
        return 1
    libs: list[str] = []
    for a in args:
        if a == "all":
            libs.extend(VALID_LIBS)
        elif a in VALID_LIBS:
            libs.append(a)
        else:
            print(f"Unknown library: {a} (valid: {', '.join(VALID_LIBS)}, all)", file=sys.stderr)
            return 1
    return fetch_libs(list(dict.fromkeys(libs)))


if __name__ == "__main__":
    raise SystemExit(main())
