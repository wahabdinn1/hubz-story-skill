#!/usr/bin/env python3
"""Portable workspace & .env discovery helpers for hubz-story-v6 (zero hardcoded user paths)."""

from __future__ import annotations

import os
from pathlib import Path


def resolve_workspace_root(start: Path | None = None) -> Path:
    env_root = os.environ.get("HUBZ_WORKSPACE_ROOT", "").strip()
    if env_root:
        p = Path(env_root).expanduser().resolve()
        if p.exists():
            return p

    # Walk upward from this script or cwd looking for .env or projects/
    seeds = [start or Path(__file__).resolve(), Path.cwd().resolve()]
    for seed in seeds:
        for cand in [seed, *seed.parents]:
            if (cand / ".env").exists() or (cand / "projects").is_dir():
                return cand
    return Path.cwd().resolve()


def load_env_value(key: str, env_path: Path | None = None, default: str = "") -> str:
    val = os.environ.get(key, "").strip()
    if val:
        return val

    candidates = []
    if env_path is not None:
        candidates.append(env_path)
    candidates.extend([Path.cwd() / ".env", resolve_workspace_root() / ".env"])

    for path in candidates:
        if path and path.exists():
            for raw in path.read_text(encoding="utf-8", errors="ignore").splitlines():
                line = raw.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                if k.strip() == key:
                    cleaned = v.strip().strip('"').strip("'")
                    if cleaned:
                        return cleaned
    return default
