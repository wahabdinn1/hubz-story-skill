#!/usr/bin/env python3
"""
Reusable 0-credit Google Flow batch asset generator for B6+ v4 episodes via gflow-cli.

Usage:
  python gflow_batch_gen.py --manifest projects/ep11-.../art_raw/manifest.json

Manifest JSON schema:
{
  "project_title": "Ep11-Nabi-Zakaria-B6Plus-v4",
  "out_dir": "c:/Users/.../projects/ep11-.../art_raw",
  "assets": [
    {"name": "bg_ep11_mihrab", "mode": "t2i", "aspect": "16:9", "prompt": "..."},
    {"name": "sheet_guard_walk_A", "mode": "i2i", "ref": "char_guard_base", "aspect": "16:9", "prompt": "..."}
  ]
}
"""

import argparse
import json
import os
import random
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path
from PIL import Image

GFLOW_EXE = (
    os.environ.get("GFLOW_EXE", "").strip()
    or shutil.which("gflow")
    or str(Path.home() / ".local" / "bin" / ("gflow.exe" if os.name == "nt" else "gflow"))
)


def build_env():
    env = os.environ.copy()
    env["PATH"] = str(Path.home() / ".local" / "bin") + os.pathsep + env.get("PATH", "")
    env["PYTHONUTF8"] = "1"
    env["GFLOW_CLI_UPDATE_CHECK"] = "0"
    return env


def run_cmd(cmd, env, timeout=300):
    res = subprocess.run(
        cmd,
        env=env,
        capture_output=True,
        text=True,
        timeout=timeout,
        encoding="utf-8",
        errors="replace",
    )
    return res.returncode, res.stdout.strip(), res.stderr.strip()


def parse_credit_balance(raw: str) -> int | None:
    """Extract numeric credit balance from gflow credits JSON or plain text output."""
    if not raw:
        return None
    # Try JSON payload (handles any leading notice lines before '{')
    idx = raw.find("{")
    if idx != -1:
        try:
            obj = json.loads(raw[idx:])
            def find_num(node):
                if isinstance(node, dict):
                    for k in ("credits", "credit_balance", "balance", "remaining_credits", "remaining", "userPaygateTierCredits"):
                        v = node.get(k)
                        if isinstance(v, (int, float)):
                            return int(v)
                    for v in node.values():
                        hit = find_num(v)
                        if hit is not None:
                            return hit
                elif isinstance(node, list):
                    for item in node:
                        hit = find_num(item)
                        if hit is not None:
                            return hit
                return None
            hit = find_num(obj)
            if hit is not None:
                return hit
        except json.JSONDecodeError:
            pass
    for pat in (r"(?:credits?|balance|remaining)[^\d]{0,16}(\d+)", r"(\d+)\s*credits?\b"):
        m = re.search(pat, raw, re.I)
        if m:
            return int(m.group(1))
    return None


def get_credits(env) -> int | None:
    rc, out, _ = run_cmd([GFLOW_EXE, "credits", "user", "--json"], env, timeout=60)
    if rc != 0 or not out:
        rc, out, _ = run_cmd([GFLOW_EXE, "credits", "user"], env, timeout=60)
    bal = parse_credit_balance(out)
    print(f"[CREDITS] balance={bal} | {out.replace(chr(10), ' | ')[:180]}", flush=True)
    return bal


def ensure_project(out_dir: Path, title: str, env) -> str:
    meta_path = out_dir / "gflow_project.json"
    if meta_path.exists():
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        if meta.get("project_id"):
            print(f"[PROJECT] Reusing existing Flow project: {meta['project_id']}", flush=True)
            return meta["project_id"]
    rc, out, err = run_cmd([GFLOW_EXE, "project", "create", "--title", title, "--json"], env, timeout=90)
    if rc != 0:
        raise RuntimeError(f"gflow project create failed ({rc}): {out}\n{err}")
    data = json.loads(out)
    proj_id = data.get("id") or data.get("project_id") or data.get("projectId")
    if not proj_id:
        raise RuntimeError(f"Could not parse project_id from: {out}")
    meta_path.write_text(json.dumps({"project_id": proj_id, "raw": data}, indent=2), encoding="utf-8")
    print(f"[PROJECT] Created Flow project: {proj_id}", flush=True)
    return proj_id


def find_existing(out_dir: Path, name: str):
    for ext in (".jpg", ".png", ".jpeg", ".webp"):
        p = out_dir / f"{name}{ext}"
        if p.exists() and p.stat().st_size > 15000:
            return p
    return None


def generate_one(asset: dict, out_dir: Path, proj_id: str, env, default_model: str = "nano3") -> bool:
    existing = find_existing(out_dir, asset["name"])
    if existing:
        im = Image.open(existing)
        print(f"[SKIP] {existing.name} already exists ({im.size[0]}x{im.size[1]})", flush=True)
        return True

    model = asset.get("model") or default_model
    # Google Flow returns JPEG bytes; pass .jpg explicitly so file discovery stays consistent
    out_file = out_dir / f"{asset['name']}.jpg"
    for attempt in range(1, 4):
        if asset["mode"] == "t2i":
            cmd = [
                GFLOW_EXE, "image", "t2i", asset["prompt"],
                "--model", model,
                "--aspect", asset["aspect"],
                "-n", "1",
                "--project", proj_id,
                "--out-file", str(out_file),
                "--json",
            ]
        elif asset["mode"] == "i2i":
            ref_path = find_existing(out_dir, asset["ref"])
            if not ref_path:
                raise RuntimeError(f"Missing ref file for {asset['name']}: {asset['ref']}")
            cmd = [
                GFLOW_EXE, "image", "i2i", asset["prompt"],
                "--ref", str(ref_path),
                "--model", model,
                "--aspect", asset["aspect"],
                "-n", "1",
                "--project", proj_id,
                "--out-file", str(out_file),
                "--json",
            ]
        else:
            raise ValueError(f"Unsupported mode: {asset['mode']}")

        print(f"[GEN {attempt}/3] {asset['name']} ({asset['mode']}, {model}, {asset['aspect']})...", flush=True)
        t0 = time.time()
        try:
            rc, out, err = run_cmd(cmd, env, timeout=240)
        except subprocess.TimeoutExpired:
            print(f"[TIMEOUT] {asset['name']} attempt {attempt}", flush=True)
            time.sleep(5)
            continue

        dt = time.time() - t0
        saved = find_existing(out_dir, asset["name"])
        if rc == 0 and saved:
            im = Image.open(saved)
            print(f"[OK] {saved.name} -> {im.size[0]}x{im.size[1]} ({dt:.1f}s)", flush=True)
            return True
        print(f"[ERR] {asset['name']} rc={rc} ({dt:.1f}s): {out[:260]} | {err[:260]}", flush=True)
        time.sleep(5)
    return False


def main():
    ap = argparse.ArgumentParser(description="0-credit gflow-cli batch generator for B6+ v5 Cinema")
    ap.add_argument("--manifest", required=True, help="Path to JSON asset manifest")
    ap.add_argument("--model", default="nano3", help="Flow image model alias (default: nano3; also nano2)")
    ap.add_argument("--jitter-min", type=float, default=2.0)
    ap.add_argument("--jitter-max", type=float, default=3.6)
    ap.add_argument("--allow-paid", action="store_true", help="Do not abort if Flow credit balance drops")
    args = ap.parse_args()

    manifest = json.loads(Path(args.manifest).read_text(encoding="utf-8"))
    out_dir = Path(manifest["out_dir"])
    out_dir.mkdir(parents=True, exist_ok=True)
    assets = manifest["assets"]
    title = manifest["project_title"]
    default_model = manifest.get("model") or args.model
    env = build_env()

    print(f"=== B6+ v5 GFLOW BATCH GENERATOR ({len(assets)} ASSETS, {default_model}, 0-CREDIT GUARD) ===", flush=True)
    credits_before = get_credits(env)
    proj_id = ensure_project(out_dir, title, env)

    ok_count = 0
    newly_generated = 0
    failed = []
    for idx, asset in enumerate(assets, 1):
        existed_before = find_existing(out_dir, asset["name"]) is not None
        print(f"\n--- [{idx}/{len(assets)}] {asset['name']} ---", flush=True)
        if generate_one(asset, out_dir, proj_id, env, default_model=default_model):
            ok_count += 1
            if not existed_before:
                newly_generated += 1
                # Guard right after the first freshly generated image so paid drift stops at 1 asset
                if newly_generated == 1 and credits_before is not None and not args.allow_paid:
                    mid_credits = get_credits(env)
                    if mid_credits is not None and mid_credits < credits_before:
                        spent = credits_before - mid_credits
                        print(
                            f"CREDIT_CHARGE_ABORT: Flow charged {spent} credits on first asset "
                            f"({credits_before} -> {mid_credits}). Stopping batch immediately.",
                            file=sys.stderr,
                            flush=True,
                        )
                        sys.exit(2)
        else:
            failed.append(asset["name"])
        if idx < len(assets):
            time.sleep(random.uniform(args.jitter_min, args.jitter_max))

    print(f"\n=== DONE: {ok_count}/{len(assets)} OK, failed={failed} ===", flush=True)
    credits_after = get_credits(env)
    if credits_before is not None and credits_after is not None:
        spent = credits_before - credits_after
        print(f"[CREDITS_AUDIT] before={credits_before} after={credits_after} spent={spent}", flush=True)
        if spent > 0 and not args.allow_paid:
            print(f"CREDIT_CHARGE_FAILED: {spent} credits consumed ({credits_before} -> {credits_after})", file=sys.stderr)
            sys.exit(2)
    if failed:
        sys.exit(1)


if __name__ == "__main__":
    main()
