#!/usr/bin/env python3
"""Previs 3.7 per-line visual cost manifest for Hubz Story episodes.

Joins remotion/src/beats.json (one VO line per row) with remotion/src/visual_plan.json
(authored during previs) and emits out/visual_cost_manifest.{md,json}.

visual_plan.json:
  {
    "_help": "mode: 3d|2.5d|card|stock",
    "lines": [
      {"line": 1, "mode": "3d", "stage": "hill",
       "assets": ["aji", "sari", "telescope"], "fx": ["carry"], "new_assets": 0}
    ]
  }

Score = mode base (3d 3 / 2.5d 2 / card 1 / stock 0) + 1 if >=3 assets
+ 1 if >=3 fx + 3 if new_assets >= 1 + 1 more if new_assets >= 2.
Tier: high >= 6, mid >= 3, low below 3.

Note: High-tier scores track new-asset build effort and stage-reuse planning
only. Never strip 3D shaders, lighting, or Full Cinema Quality to lower this score
(STYLE.md Quality-First Visual Budget always takes precedence).

Usage:
  python scripts/visual_cost_manifest.py --ep-dir projects/season-<N>/<ep>
  python scripts/visual_cost_manifest.py --ep-dir projects/season-<N>/<ep> --write-skeleton
"""
from __future__ import annotations

import argparse
import json
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from win_encoding import ensure_utf8_output

ensure_utf8_output()

MODES = {"3d": 3, "2.5d": 2, "card": 1, "stock": 0}
HIGH_TIER_BUDGET = 0.35


def load_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def score_row(row: dict) -> int:
    score = MODES.get(str(row.get("mode", "")), 0)
    score += 1 if len(row.get("assets") or []) >= 3 else 0
    score += 1 if len(row.get("fx") or []) >= 3 else 0
    new_assets = int(row.get("new_assets") or 0)
    score += 3 if new_assets >= 1 else 0
    score += 1 if new_assets >= 2 else 0
    return score


def tier_for(score: int) -> str:
    return "high" if score >= 6 else "mid" if score >= 3 else "low"


def validate(beats: dict, plan: dict) -> tuple[list[dict], list[str]]:
    errors: list[str] = []
    beat_lines = beats.get("lines") or []
    if not beat_lines:
        return [], ["beats.json has no lines"]

    expected = {int(line["line"]) for line in beat_lines if "line" in line}
    by_line: dict[int, dict] = {}
    for i, row in enumerate(plan.get("lines") or [], start=1):
        n = row.get("line")
        if not isinstance(n, int):
            errors.append(f"plan row {i} has no integer 'line'")
            continue
        if n in by_line:
            errors.append(f"duplicate visual plan for line {n}")
            continue
        for key in ("assets", "fx"):
            if key in row and not isinstance(row[key], list):
                errors.append(f"line {n}: '{key}' must be a list")
        by_line[n] = row
    for n in sorted(expected - set(by_line)):
        errors.append(f"missing visual plan for line {n}")
    for n in sorted(set(by_line) - expected):
        errors.append(f"visual plan has unknown line {n}")

    rows: list[dict] = []
    for line in beat_lines:
        n = int(line["line"])
        row = by_line.get(n, {})
        mode = str(row.get("mode", ""))
        if mode not in MODES:
            errors.append(f"line {n}: mode {mode!r} is not one of {sorted(MODES)}")
        start = float(line.get("start", 0))
        end = float(line.get("end", 0))
        score = score_row(row)
        rows.append({
            "line": n,
            "text": line.get("text", ""),
            "start": round(start, 3),
            "end": round(end, 3),
            "sec": round(end - start, 3),
            "mode": mode,
            "stage": str(row.get("stage", "")),
            "assets": row.get("assets") or [],
            "fx": row.get("fx") or [],
            "new_assets": int(row.get("new_assets") or 0),
            "score": score,
            "tier": tier_for(score),
        })
    return rows, errors


def build_summary(beats: dict, rows: list[dict]) -> tuple[dict, list[str]]:
    tiers = Counter(row["tier"] for row in rows)
    duration = float(beats.get("durationSec") or sum(row["sec"] for row in rows))
    high_sec = sum(row["sec"] for row in rows if row["tier"] == "high")
    warnings = []
    if duration > 0 and high_sec / duration > HIGH_TIER_BUDGET:
        warnings.append(
            f"high-workload lines (new-asset/FX density, reuse planning only; never downgrade 3D lighting/shaders) = "
            f"{high_sec:.1f}s ({high_sec / duration * 100:.0f}% of runtime > {HIGH_TIER_BUDGET * 100:.0f}%)"
        )
    summary = {
        "lines": len(rows),
        "durationSec": round(duration, 3),
        "tiers": {k: tiers.get(k, 0) for k in ("low", "mid", "high")},
        "newAssets": sum(row["new_assets"] for row in rows),
        "highTierSec": round(high_sec, 3),
    }
    return summary, warnings


def render_md(rows: list[dict], summary: dict, warnings: list[str], errors: list[str]) -> str:
    out = [
        "# Visual Cost Manifest",
        "",
        f"Lines: **{summary['lines']}** | Duration: **{summary['durationSec']:.1f}s** | "
        f"low/mid/high: **{summary['tiers']['low']}/{summary['tiers']['mid']}/{summary['tiers']['high']}** | "
        f"new assets: **{summary['newAssets']}**",
        "",
        "| # | sec | mode | stage | assets | fx | new | score | tier | VO line |",
        "|---:|---:|---|---|---:|---:|---:|---:|---|---|",
    ]
    for row in rows:
        text = str(row["text"]).replace("|", "/")
        if len(text) > 64:
            text = text[:61] + "..."
        out.append(
            f"| {row['line']} | {row['sec']:.1f} | {row['mode'] or '-'} | {row['stage'] or '-'} | "
            f"{len(row['assets'])} | {len(row['fx'])} | {row['new_assets']} | {row['score']} | {row['tier']} | {text} |"
        )
    if warnings:
        out.extend(["", "## Warnings", *[f"- {w}" for w in warnings]])
    if errors:
        out.extend(["", "## Errors", *[f"- {e}" for e in errors]])
    return "\n".join(out) + "\n"


def write_skeleton(beats: dict, plan_path: Path) -> None:
    skeleton = {
        "_help": "mode: 3d|2.5d|card|stock; fill stage, assets, fx, new_assets per line",
        "lines": [
            {"line": int(line["line"]), "mode": "", "stage": "", "assets": [], "fx": [], "new_assets": 0}
            for line in beats.get("lines") or []
        ],
    }
    plan_path.parent.mkdir(parents=True, exist_ok=True)
    plan_path.write_text(json.dumps(skeleton, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--ep-dir", required=True, help="Episode directory under projects/")
    ap.add_argument("--plan", default="", help="Override visual_plan.json path")
    ap.add_argument("--out", default="", help="Override output directory (default: <ep>/out)")
    ap.add_argument("--write-skeleton", action="store_true", help="Seed remotion/src/visual_plan.json from beats.json")
    args = ap.parse_args()

    ep = Path(args.ep_dir).resolve()
    beats_path = ep / "remotion" / "src" / "beats.json"
    if not beats_path.exists():
        print(f"VISUAL_COST_MANIFEST_FAIL missing {beats_path}")
        return 1
    beats = load_json(beats_path)

    plan_path = Path(args.plan).resolve() if args.plan else ep / "remotion" / "src" / "visual_plan.json"
    if not plan_path.exists():
        if args.write_skeleton:
            write_skeleton(beats, plan_path)
            print(f"VISUAL_COST_MANIFEST_SKELETON_WRITTEN path={plan_path}")
            return 2
        print(f"VISUAL_COST_MANIFEST_FAIL missing {plan_path} (run with --write-skeleton)")
        return 1

    rows, errors = validate(beats, load_json(plan_path))
    summary, warnings = build_summary(beats, rows)
    out_dir = Path(args.out).resolve() if args.out else ep / "out"
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "visual_cost_manifest.json").write_text(
        json.dumps({"summary": summary, "warnings": warnings, "errors": errors, "lines": rows}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (out_dir / "visual_cost_manifest.md").write_text(render_md(rows, summary, warnings, errors), encoding="utf-8")

    for w in warnings:
        print(f"WARN: {w}")
    for e in errors:
        print(f"ERR:  {e}")
    print(
        f"VISUAL_COST_MANIFEST lines={summary['lines']} tiers={summary['tiers']} "
        f"high_sec={summary['highTierSec']:.1f} new_assets={summary['newAssets']}"
    )
    print("VISUAL_COST_MANIFEST_PASS" if not errors else "VISUAL_COST_MANIFEST_FAIL")
    return 0 if not errors else 1


if __name__ == "__main__":
    raise SystemExit(main())
