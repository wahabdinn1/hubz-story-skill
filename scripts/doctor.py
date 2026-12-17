#!/usr/bin/env python3
"""Environment doctor & safe setup helper for hubz-story-skill.

Stdlib-only so it runs even before Python dependencies are installed.
Never prints or logs raw API key values.
"""

from __future__ import annotations

import argparse
import getpass
import importlib.util
import json
import os
import platform
import re
import shutil
import subprocess
import sys
from pathlib import Path

from _paths import load_env_value, resolve_workspace_root

SKILL_DIR = Path(__file__).resolve().parent.parent
LAST30DAYS_ENV = Path.home() / ".config" / "last30days" / ".env"

ALLOWED_KEYS = {
    "GEMINI_API_KEY",
    "GEMINI_API_KEY_1",
    "GEMINI_API_KEY_2",
    "GEMINI_API_KEY_3",
    "SCRAPECREATORS_API_KEY",
    "CLOUDFLARE_ACCOUNT_ID",
    "CLOUDFLARE_API_TOKEN",
    "MUSE2API_URL",
    "MUSE2API_KEY",
    "HUBZ_WORKSPACE_ROOT",
    "GFLOW_EXE",
}

PYTHON_MODULES = [
    ("numpy", "numpy", True),
    ("scipy", "scipy", True),
    ("soundfile", "soundfile", True),
    ("soxr", "soxr", True),
    ("PIL", "pillow", True),
    ("whisper", "openai-whisper", True),
    ("numba", "numba", False),
    ("torch", "torch", False),
    ("transformers", "transformers", False),
    ("earshot", "earshot", False),
]


def _run_ver(exe: str, args: list[str]) -> str:
    try:
        res = subprocess.run(
            [exe, *args],
            capture_output=True,
            text=True,
            timeout=12,
        )
        out = (res.stdout or res.stderr or "").strip().splitlines()
        return out[0][:80] if out else f"rc={res.returncode}"
    except Exception as exc:
        return f"error: {exc}"


def _find_gflow() -> str | None:
    env_exe = load_env_value("GFLOW_EXE")
    if env_exe and Path(env_exe).is_file():
        return env_exe
    found = shutil.which("gflow")
    if found:
        return found
    for cand in [
        Path.home() / ".local" / "bin" / "gflow.exe",
        Path.home() / ".local" / "bin" / "gflow",
    ]:
        if cand.is_file():
            return str(cand)
    return None


def _find_chrome() -> str | None:
    for name in ("chrome", "google-chrome", "chromium", "chromium-browser"):
        found = shutil.which(name)
        if found:
            return found
    for cand in [
        Path(r"C:\Program Files\Google\Chrome\Application\chrome.exe"),
        Path(r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"),
        Path("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"),
    ]:
        if cand.is_file():
            return str(cand)
    return None


def _find_earshot(py_exe: Path | None) -> str | None:
    if py_exe is not None:
        for cand in [py_exe.parent / "earshot.exe", py_exe.parent / "earshot"]:
            if cand.is_file():
                return str(cand)
    found = shutil.which("earshot")
    return found if found else None


def _detect_venv_python(workspace: Path) -> Path | None:
    candidates = [
        workspace / ".venv" / "Scripts" / "python.exe",
        workspace / ".venv" / "bin" / "python",
        SKILL_DIR / ".venv" / "Scripts" / "python.exe",
        SKILL_DIR / ".venv" / "bin" / "python",
        workspace / "claude-code-video-toolkit" / ".venv" / "Scripts" / "python.exe",
        workspace / "claude-code-video-toolkit" / ".venv" / "bin" / "python",
    ]
    for cand in candidates:
        if cand.is_file():
            return cand
    return None


def _check_python_modules(py_exe: Path) -> dict[str, bool]:
    if py_exe.resolve() == Path(sys.executable).resolve():
        return {mod: importlib.util.find_spec(mod) is not None for mod, _, _ in PYTHON_MODULES}
    code = (
        "import importlib.util, json; "
        f"mods={[m for m, _, _ in PYTHON_MODULES]!r}; "
        "print(json.dumps({m: importlib.util.find_spec(m) is not None for m in mods}))"
    )
    try:
        res = subprocess.run([str(py_exe), "-c", code], capture_output=True, text=True, timeout=15)
        if res.returncode == 0 and res.stdout.strip():
            return json.loads(res.stdout.strip().splitlines()[-1])
    except Exception:
        pass
    return {mod: False for mod, _, _ in PYTHON_MODULES}


def _env_has_key(path: Path, key: str) -> bool:
    if not path.is_file():
        return False
    for raw in path.read_text(encoding="utf-8", errors="ignore").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        if k.strip() == key and v.strip().strip('"').strip("'"):
            return True
    return False


def _upsert_env_key(path: Path, key: str, value: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    lines: list[str] = []
    if path.is_file():
        lines = path.read_text(encoding="utf-8", errors="ignore").splitlines()
    pattern = re.compile(rf"^\s*#?\s*{re.escape(key)}\s*=")
    replaced = False
    new_lines: list[str] = []
    for line in lines:
        if not replaced and re.match(rf"^\s*{re.escape(key)}\s*=", line):
            new_lines.append(f"{key}={value}")
            replaced = True
        else:
            new_lines.append(line)
    if not replaced:
        # Also uncomment template placeholder if present and blank
        for idx, line in enumerate(new_lines):
            if pattern.match(line):
                new_lines[idx] = f"{key}={value}"
                replaced = True
                break
    if not replaced:
        new_lines.append(f"{key}={value}")
    path.write_text("\n".join(new_lines) + "\n", encoding="utf-8")
    if os.name != "nt":
        try:
            os.chmod(path, 0o600)
        except OSError:
            pass


def _fix_hint_cli(tool: str) -> str:
    is_win = platform.system() == "Windows"
    hints = {
        "node": "scoop install nodejs-lts (or winget install OpenJS.NodeJS.LTS)" if is_win else "brew install node",
        "ffmpeg": "scoop install ffmpeg" if is_win else "brew install ffmpeg",
        "ffprobe": "installed alongside ffmpeg",
        "uv": "scoop install uv" if is_win else "brew install uv",
        "yt-dlp": "scoop install yt-dlp" if is_win else "brew install yt-dlp",
        "gflow": "install gflow-cli and place gflow on PATH (or set GFLOW_EXE in .env)",
        "chrome": "install Google Chrome for ProofClipCard headless webpage captures",
        "earshot": "uv pip install --python <venv> \"earshot[listen,images] @ git+https://github.com/Leonxlnx/earshot\"",
    }
    return hints.get(tool, f"install {tool} and add it to PATH")


def collect_audit() -> dict:
    workspace = resolve_workspace_root()
    ws_env = workspace / ".env"
    venv_py = _detect_venv_python(workspace)
    active_py = venv_py or Path(sys.executable)

    py_ver = _run_ver(str(active_py), ["--version"])
    node_exe = shutil.which("node")
    ffmpeg_exe = shutil.which("ffmpeg")
    ffprobe_exe = shutil.which("ffprobe")
    uv_exe = shutil.which("uv")
    ytdlp_exe = shutil.which("yt-dlp")
    gflow_exe = _find_gflow()
    chrome_exe = _find_chrome()
    earshot_exe = _find_earshot(active_py)

    cli = [
        {"name": "python", "required": True, "ok": True, "detail": f"{py_ver} ({active_py})", "fix": ""},
        {"name": "node", "required": True, "ok": bool(node_exe), "detail": _run_ver(node_exe, ["-v"]) if node_exe else "missing", "fix": _fix_hint_cli("node")},
        {"name": "ffmpeg", "required": True, "ok": bool(ffmpeg_exe), "detail": _run_ver(ffmpeg_exe, ["-version"]) if ffmpeg_exe else "missing", "fix": _fix_hint_cli("ffmpeg")},
        {"name": "ffprobe", "required": True, "ok": bool(ffprobe_exe), "detail": _run_ver(ffprobe_exe, ["-version"]) if ffprobe_exe else "missing", "fix": _fix_hint_cli("ffprobe")},
        {"name": "gflow", "required": False, "ok": bool(gflow_exe), "detail": _run_ver(gflow_exe, ["--version"]) if gflow_exe else "missing (0-credit image gen)", "fix": _fix_hint_cli("gflow")},
        {"name": "chrome", "required": False, "ok": bool(chrome_exe), "detail": chrome_exe or "missing (long-form ProofClipCard)", "fix": _fix_hint_cli("chrome")},
        {"name": "yt-dlp", "required": False, "ok": bool(ytdlp_exe), "detail": _run_ver(ytdlp_exe, ["--version"]) if ytdlp_exe else "missing (last30days YouTube)", "fix": _fix_hint_cli("yt-dlp")},
        {"name": "uv", "required": False, "ok": bool(uv_exe), "detail": _run_ver(uv_exe, ["--version"]) if uv_exe else "missing (fast venv helper)", "fix": _fix_hint_cli("uv")},
        {"name": "earshot", "required": False, "ok": bool(earshot_exe), "detail": _run_ver(earshot_exe, ["--version"]) if earshot_exe else "missing (optional local 48 kHz foley/SFX gen & audio audit)", "fix": _fix_hint_cli("earshot")},
    ]

    mod_status = _check_python_modules(active_py)
    py_pkgs = [
        {"name": pkg, "module": mod, "required": req, "ok": bool(mod_status.get(mod, False))}
        for mod, pkg, req in PYTHON_MODULES
    ]

    env_keys = []
    for key, req, note in [
        ("GEMINI_API_KEY", True, "Gemini 3.8 Flash TTS (required for VO)"),
        ("SCRAPECREATORS_API_KEY", False, "last30days & social research (TikTok/IG/YT comments)"),
        ("CLOUDFLARE_API_TOKEN", False, "Optional Cloudflare Workers AI FLUX.2-klein-4B backup image gen (10k free neurons/day)"),
        ("MUSE2API_URL", False, "Optional local image/i2v adapter"),
    ]:
        present_ws = bool(load_env_value(key, env_path=ws_env))
        present_l30 = _env_has_key(LAST30DAYS_ENV, key) if key == "SCRAPECREATORS_API_KEY" else False
        sources = []
        if os.environ.get(key, "").strip():
            sources.append("process-env")
        if _env_has_key(ws_env, key):
            sources.append("workspace .env")
        if present_l30:
            sources.append("~/.config/last30days/.env")
        env_keys.append({
            "name": key,
            "required": req,
            "ok": present_ws or present_l30,
            "sources": sources,
            "note": note,
        })

    instruments_idx = SKILL_DIR / "scripts" / "audio_engine" / "instruments" / "index.json"
    inst_count = 0
    if instruments_idx.is_file():
        try:
            data = json.loads(instruments_idx.read_text(encoding="utf-8"))
            inst_count = len(data) if isinstance(data, (dict, list)) else 0
        except Exception:
            inst_count = 0

    brand_cfg = SKILL_DIR / "brand.config.json"
    assets = [
        {
            "name": "CC0 48 kHz instruments",
            "required": True,
            "ok": instruments_idx.is_file() and inst_count > 0,
            "detail": f"{inst_count} entries in index.json" if inst_count else "missing (run --install-instruments)",
        },
        {
            "name": "workspace .env",
            "required": True,
            "ok": ws_env.is_file(),
            "detail": str(ws_env) if ws_env.is_file() else f"missing at {ws_env} (run --init)",
        },
        {
            "name": "brand.config.json",
            "required": False,
            "ok": brand_cfg.is_file(),
            "detail": str(brand_cfg) if brand_cfg.is_file() else "using defaults (run --init to customize)",
        },
        {
            "name": "last30days .env",
            "required": False,
            "ok": LAST30DAYS_ENV.is_file(),
            "detail": str(LAST30DAYS_ENV) if LAST30DAYS_ENV.is_file() else f"not configured ({LAST30DAYS_ENV})",
        },
    ]

    missing_required = (
        [c["name"] for c in cli if c["required"] and not c["ok"]]
        + [p["name"] for p in py_pkgs if p["required"] and not p["ok"]]
        + [k["name"] for k in env_keys if k["required"] and not k["ok"]]
        + [a["name"] for a in assets if a["required"] and not a["ok"]]
    )

    return {
        "workspace": str(workspace),
        "skill_dir": str(SKILL_DIR),
        "python_checked": str(active_py),
        "ready": len(missing_required) == 0,
        "missing_required": missing_required,
        "cli": cli,
        "python_packages": py_pkgs,
        "env_keys": env_keys,
        "assets": assets,
    }


def print_report(report: dict) -> None:
    print(f"hubz-story-skill doctor | workspace: {report['workspace']}")
    print(f"python checked: {report['python_checked']}")
    print()

    print("CLI tools:")
    for item in report["cli"]:
        tag = "OK" if item["ok"] else ("MISSING" if item["required"] else "OPTIONAL")
        line = f"  [{tag:8}] {item['name']:10} {item['detail']}"
        if not item["ok"] and item["fix"]:
            line += f" | fix: {item['fix']}"
        print(line)

    print("\nPython packages:")
    missing_pkgs = [p["name"] for p in report["python_packages"] if not p["ok"]]
    for p in report["python_packages"]:
        tag = "OK" if p["ok"] else ("MISSING" if p["required"] else "OPTIONAL")
        print(f"  [{tag:8}] {p['name']}")
    if missing_pkgs:
        print(f"  fix: \"{report['python_checked']}\" -m pip install {' '.join(missing_pkgs)}")

    print("\nEnvironment & API keys (values never printed):")
    for k in report["env_keys"]:
        tag = "OK" if k["ok"] else ("MISSING" if k["required"] else "OPTIONAL")
        src = ", ".join(k["sources"]) if k["sources"] else "not set"
        print(f"  [{tag:8}] {k['name']:24} ({src}) | {k['note']}")

    print("\nAssets & config:")
    for a in report["assets"]:
        tag = "OK" if a["ok"] else ("MISSING" if a["required"] else "OPTIONAL")
        print(f"  [{tag:8}] {a['name']:24} {a['detail']}")

    print()
    if report["ready"]:
        print("DOCTOR_STATUS: READY (all required dependencies & keys present)")
    else:
        print(f"DOCTOR_STATUS: ACTION_REQUIRED ({', '.join(report['missing_required'])})")


def cmd_init() -> int:
    workspace = resolve_workspace_root()
    ws_env = workspace / ".env"
    example_env = SKILL_DIR / ".env.example"
    if not ws_env.is_file() and example_env.is_file():
        shutil.copyfile(example_env, ws_env)
        print(f"Created {ws_env} from .env.example (fill in your API keys).")
    else:
        print(f"Kept existing {ws_env} (never overwritten).")

    brand_dst = SKILL_DIR / "brand.config.json"
    brand_src = SKILL_DIR / "brand.config.example.json"
    if not brand_dst.is_file() and brand_src.is_file():
        shutil.copyfile(brand_src, brand_dst)
        print(f"Created {brand_dst} from brand.config.example.json.")
    else:
        print(f"Kept existing {brand_dst}.")
    return 0


def cmd_store_key(key_name: str, sync_last30days: bool) -> int:
    key = key_name.strip().upper()
    if key not in ALLOWED_KEYS:
        print(f"ERROR: Unsupported key '{key}'. Allowed: {', '.join(sorted(ALLOWED_KEYS))}", file=sys.stderr)
        return 2

    if not sys.stdin.isatty():
        val = sys.stdin.read().strip()
    else:
        val = getpass.getpass(f"Enter value for {key} (input hidden): ").strip()
    if not val:
        print(f"ERROR: Empty value for {key}; nothing written.", file=sys.stderr)
        return 2

    workspace = resolve_workspace_root()
    ws_env = workspace / ".env"
    _upsert_env_key(ws_env, key, val)
    print(f"Saved {key}=**** -> {ws_env}")

    if sync_last30days and key == "SCRAPECREATORS_API_KEY":
        _upsert_env_key(LAST30DAYS_ENV, "SCRAPECREATORS_API_KEY", val)
        if not _env_has_key(LAST30DAYS_ENV, "INCLUDE_SOURCES"):
            _upsert_env_key(
                LAST30DAYS_ENV,
                "INCLUDE_SOURCES",
                "tiktok,instagram,youtube_comments,tiktok_comments,instagram_comments",
            )
        if not _env_has_key(LAST30DAYS_ENV, "LAST30DAYS_YT_SC_MIN_ITEMS"):
            _upsert_env_key(LAST30DAYS_ENV, "LAST30DAYS_YT_SC_MIN_ITEMS", "0")
        if not _env_has_key(LAST30DAYS_ENV, "LAST30DAYS_REDDIT_SC_MIN_ITEMS"):
            _upsert_env_key(LAST30DAYS_ENV, "LAST30DAYS_REDDIT_SC_MIN_ITEMS", "0")
        _upsert_env_key(LAST30DAYS_ENV, "SETUP_COMPLETE", "true")
        print(f"Synced {key}=**** + defaults -> {LAST30DAYS_ENV}")
    return 0


def cmd_install_instruments() -> int:
    fetcher = SKILL_DIR / "scripts" / "audio_engine" / "fetch_instruments.py"
    if not fetcher.is_file():
        print(f"ERROR: {fetcher} not found.", file=sys.stderr)
        return 1
    return subprocess.call([sys.executable, str(fetcher)])


def main() -> int:
    parser = argparse.ArgumentParser(description="Hubz Story Skill environment doctor & setup helper")
    parser.add_argument("--json", action="store_true", help="Output audit as JSON")
    parser.add_argument("--init", action="store_true", help="Create missing .env and brand.config.json from templates without overwriting")
    parser.add_argument("--store-key", metavar="KEY_NAME", help="Safely store an API key from stdin/hidden prompt into workspace .env")
    parser.add_argument("--sync-last30days", action="store_true", help="When storing SCRAPECREATORS_API_KEY, also sync to ~/.config/last30days/.env")
    parser.add_argument("--install-instruments", action="store_true", help="Download CC0 48 kHz orchestral samples via audio_engine/fetch_instruments.py")
    args = parser.parse_args()

    if args.init:
        return cmd_init()
    if args.store_key:
        return cmd_store_key(args.store_key, args.sync_last30days)
    if args.install_instruments:
        return cmd_install_instruments()

    report = collect_audit()
    if args.json:
        print(json.dumps(report, indent=2))
    else:
        print_report(report)
    return 0 if report["ready"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
