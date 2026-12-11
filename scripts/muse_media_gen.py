#!/usr/bin/env python3
"""Optional muse2api media adapter for Hubz Story v6 (t2i, i2i Data URL, i2v MP4).

Reads MUSE2API_URL (default: http://127.0.0.1:18610) and MUSE2API_KEY from .env or
environment variables. Automatically base64-encodes local reference images as Data URLs
(satisfying muse2api SSRF protections) and conforms generated i2v MP4s to 30 fps CFR
yuv420p for deterministic Remotion <OffthreadVideo> playback.
"""

from __future__ import annotations

import argparse
import base64
import json
import mimetypes
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

from _paths import load_env_value


def to_data_url(path: Path) -> str:
    mime, _ = mimetypes.guess_type(str(path))
    mime = mime or "image/png"
    b64 = base64.b64encode(path.read_bytes()).decode("ascii")
    return f"data:{mime};base64,{b64}"


def api_request(url: str, api_key: str, payload: dict | None = None, timeout: int = 180) -> dict:
    headers = {"Authorization": f"Bearer {api_key}"}
    data = None
    method = "GET"
    if payload is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(payload).encode("utf-8")
        method = "POST"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8", errors="ignore")[:400]
        raise RuntimeError(f"muse2api HTTP {e.code} on {url}: {detail}") from None


def download_media(media_url: str, api_key: str, dst: Path) -> None:
    req = urllib.request.Request(media_url, headers={"Authorization": f"Bearer {api_key}"})
    dst.parent.mkdir(parents=True, exist_ok=True)
    with urllib.request.urlopen(req, timeout=180) as resp:
        dst.write_bytes(resp.read())


def conform_video_30fps(raw_mp4: Path, out_mp4: Path) -> None:
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error", "-i", str(raw_mp4),
            "-r", "30", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18",
            "-an", "-movflags", "+faststart", str(out_mp4),
        ],
        check=True,
    )


def main() -> int:
    ap = argparse.ArgumentParser(description="Optional muse2api image/video adapter for Hubz Story v6")
    ap.add_argument("--mode", choices=["t2i", "i2i", "t2v", "i2v"], required=True)
    ap.add_argument("--prompt", type=str, required=True)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--ref", type=Path, action="append", default=[], help="Local reference image(s) for i2i or i2v")
    ap.add_argument("--size", type=str, default="16:9", help="Aspect ratio (16:9, 9:16, 1:1)")
    ap.add_argument("--duration", type=int, default=5, help="Video duration in seconds (for t2v/i2v)")
    ap.add_argument("--poll-sec", type=float, default=3.0)
    ap.add_argument("--timeout-sec", type=float, default=600.0)
    ap.add_argument("--env-file", type=Path, default=None)
    ap.add_argument("--dry-run", action="store_true", help="Validate args and print request skeleton without calling API")
    args = ap.parse_args()

    if args.mode in ("i2i", "i2v") and not args.ref:
        ap.error(f"--mode {args.mode} requires at least one --ref image.")
    for rp in args.ref:
        if not rp.exists():
            print(f"ERROR: Reference image not found: {rp}", file=sys.stderr)
            return 1

    base_url = load_env_value("MUSE2API_URL", env_path=args.env_file, default="http://127.0.0.1:18610").rstrip("/")
    api_key = load_env_value("MUSE2API_KEY", env_path=args.env_file)

    if args.dry_run:
        print(f"MUSE_DRY_RUN mode={args.mode} base={base_url} refs={len(args.ref)} size={args.size} out={args.out}")
        return 0

    if not api_key:
        print("ERROR: MUSE2API_KEY not found in .env or environment.", file=sys.stderr)
        return 1

    data_urls = [to_data_url(rp) for rp in args.ref]

    if args.mode in ("t2i", "i2i"):
        payload: dict = {"model": "muse-image", "prompt": args.prompt, "size": args.size, "response_format": "url"}
        if data_urls:
            payload["image"] = data_urls[0] if len(data_urls) == 1 else data_urls
        resp = api_request(f"{base_url}/v1/images/generations", api_key, payload=payload)
        media_url = (resp.get("data") or [{}])[0].get("url")
        if not media_url:
            raise RuntimeError(f"Unexpected muse2api image response: {str(resp)[:300]}")
        download_media(media_url, api_key, args.out)
        print(f"MUSE_IMAGE_OK out={args.out} bytes={args.out.stat().st_size}")
        return 0

    # Video async task (/v1/videos -> poll /v1/videos/{id})
    payload = {"model": "muse-video", "prompt": args.prompt, "duration": args.duration, "size": args.size}
    if data_urls:
        payload["image"] = data_urls[0]
    task = api_request(f"{base_url}/v1/videos", api_key, payload=payload)
    task_id = task.get("id")
    if not task_id:
        raise RuntimeError(f"Unexpected muse2api video task response: {str(task)[:300]}")

    t0 = time.time()
    while True:
        status_resp = api_request(f"{base_url}/v1/videos/{task_id}", api_key)
        st = status_resp.get("status", "")
        if st == "succeeded":
            media_url = (status_resp.get("result") or {}).get("url")
            if not media_url:
                raise RuntimeError(f"Video succeeded but missing result.url: {status_resp}")
            raw_mp4 = args.out.with_name(f"_{args.out.stem}_raw_muse.mp4")
            download_media(media_url, api_key, raw_mp4)
            if raw_mp4.stat().st_size < 1024:
                head = raw_mp4.read_bytes()[:40]
                raw_mp4.unlink(missing_ok=True)
                raise RuntimeError(
                    f"muse2api returned a stub/mock video ({head!r}); switch MUSE2API_DRIVER=browser and restart."
                )
            conform_video_30fps(raw_mp4, args.out)
            raw_mp4.unlink(missing_ok=True)
            print(f"MUSE_VIDEO_OK task={task_id} out={args.out} bytes={args.out.stat().st_size} elapsed={time.time()-t0:.1f}s")
            return 0
        if st in ("failed", "canceled", "error"):
            raise RuntimeError(f"muse2api video task {task_id} ended with status={st}: {status_resp}")
        if time.time() - t0 > args.timeout_sec:
            raise TimeoutError(f"muse2api video task {task_id} timed out after {args.timeout_sec:.0f}s")
        time.sleep(args.poll_sec)


if __name__ == "__main__":
    raise SystemExit(main())
