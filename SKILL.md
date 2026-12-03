---
name: hubz-story-skill
description: >-
  Use when planning, scripting, producing, or reviewing vertical 9:16 3D animated storytelling
  Shorts/Reels across Islamic history and prophets, world history, or popular science; when
  running Gate 1 treatments, Gate 2 metadata/thumbnails, or Phase 6 retention reviews; or when
  checking adab, primary sources, 3D PBR staging, broadcast audio, and 4-platform captions.
---

# Hubz Story Skill (`v1.1.0` · Unified 3-Profile Smart Hybrid 2.5D + 3D Studio)

Produce broadcast-grade vertical (`1080x1920`, `30 fps`) animated storytelling Shorts/Reels from a single self-contained skill. Select **1 Topic Profile** at Phase 0 (`islamic`, `sejarah`, or `sains`) while sharing one unified **Smart Hybrid (`2.5D Cinematic Depth Parallax` + `3D PBR Hero Cutaways`)** engine, audio pipeline, and 2026 publishing workflow.

> **Channel Branding Config:** Copy `brand.config.example.json` to local gitignored `brand.config.json` to set your own channel handles, playlist names, palette, and optional Obsidian tracker path. Never commit secrets or personal channel IDs.

---

## Topic Profile Router (Load ONLY the 1 Active Profile)

| Profile (`--pillar`) | Use For | Load This Profile Guide | Key Differentiator |
|---|---|---|---|
| **`islamic`** | Kisah Nabi, sirah, sejarah peradaban Islam | [`references/profiles/islamic.md`](references/profiles/islamic.md) | **Dalil Verification (`QS.`/`HR.` shahih)**, strict **Adab `0` Prophet faces/bodies**, `<DalilCard />`, `~75%` 2.5D cinematic depth landscapes + `~25%` 3D hero/mascot |
| **`sejarah`** | Sejarah dunia, arkeologi, tragedi bersejarah | [`references/profiles/sejarah.md`](references/profiles/sejarah.md) | **Primary Source + live URL**, `<SourceCard />`, `~70%` 2.5D cinematic depth scenes (dignified archival/monochrome for tragedies) + `~30%` 3D PBR Hero Cutaway |
| **`sains`** | Sains populer, fisika, geologi, antariksa | [`references/profiles/sains.md`](references/profiles/sains.md) | **Institutional Source + live URL** (`NASA`/`BMKG`/`USGS`/`ICAO`), **Scientific Accuracy Guard**, `~65%` 3D PBR globes/diagrams + `~35%` 2.5D human hooks |

---

## Single Source of Truth Numeric Spec (`v1.1.0` — Authoritative Across All Guides)

| Parameter | Locked Standard |
|---|---|
| **Visual Mode** | **Smart Hybrid (`2.5D Cinematic Depth Parallax` + `3D PBR Hero Cutaways`):** `sejarah`/`islamic` use `~70-75%` rich 2.5D illustrated worlds (`gflow_batch_gen.py` + `depth_map_gen.py` parallax + `<PaperCutSprite3D />`) + `~25-30%` bespoke 3D PBR Hero diagrams/maps (`Hubz3DWorlds.tsx`); `sains` uses `~65%` 3D PBR globes/cutaways + `~35%` 2.5D human hooks; tragedies stay dignified archival/monochrome; `islamic` enforces strict `0` Prophet face/body depiction |
| **Script Length & Language** | **`190-255` words** · **`90-120s`** target (`130s` hard max) · Bahasa Indonesia lisan baku-natural (zero phonetic leaks, zero em-dashes, zero listicles) |
| **Voice Tempo & Pauses** | **`130-136 WPM`** (`Charon`, adaptive `atempo`) · routine **`0.32s`**, question **`0.48s`**, hook breath **`0.70s`**, Act 3 Hush Silence **`1.05s`** |
| **Narrative Engine** | 5-Act Curiosity + 2nd-person POV + **Detective Pivot (`TAPI` or curiosity question — literal `MAKANYA` optional)** + Binary A/B CTA |
| **Burned-In Subtitles** | `<SmartKaraokeCaption maxWords={3} maxChars={24} />` (**up to 3 words**, `#FFD700` active highlight, `#1A1A2E` stroke, `gap: 22`) |
| **Audio Broadcast Master** | `48 kHz` real instruments (`scripts/audio_engine/`) -> `scripts/master_mux.py` (**`-14.0 LUFS`**, true peak **`<= -1.0 dBFS`**, `alimiter latency=1`) |
| **Titles & Clean Thumbnails** | YT=FB Line 1 (`<=45` chars ideal, `58` max, `100/100` `scripts/yt_title_lint.py`, `0` duration words) · `scripts/make_thumbnails.py --clean` (`2-3` words, `0` title overlap, `0` episode/source pills) |
| **2026 Platform Captions** | Distinct formula per platform: YT `150-300`c SEO · IG `80-200`c DM Share CTA · FB `<=200`c 3-line punch (`0` episode label/`0` tags/`0` URL) · TikTok `<=110`c (`<=250` total, lowercase tags) · Pinned Comment **`> ` blockquote** |

---

## Core Reference Guides (Read Only What Your Current Phase Needs)

| Guide | Responsibility | When to Read |
|---|---|---|
| [`references/DIRECTOR.md`](references/DIRECTOR.md) | 5-Act Curiosity Immersion, **0-3s Golden Time Hook**, **One Native Move**, **Music Cue Map**, `TREATMENT.md` (7 sections), and camera grammar | **Phase 0 (Gate 1)** |
| [`references/STYLE.md`](references/STYLE.md) | Shared White-Glove Stickman DNA, 3D PBR visual polish, official 3D Lantern Mascot finale, 3-word karaoke captions, and [`references/prompt-recipes.md`](references/prompt-recipes.md) | **Phase 0 & Phase 2** |
| [`references/TECHNIQUE.md`](references/TECHNIQUE.md) | Portable Phase 1–4 pipeline: `gemini_tts_gen.py`, `align_vo.py`, `asr_check.py`, `audio_engine/`, `gflow_batch_gen.py`, `slice_and_key_sprites.py`, Remotion render, `master_mux.py`, QA Gates 1–4 | **Phase 1–4** |
| [`references/PUBLISHING.md`](references/PUBLISHING.md) | Live 4-platform Keyword Mapping Table, 2026 Short-Form Caption Standard, Objection-Killer Pinned Comment (`> ` blockquote), `--clean` dual thumbnails, bundled linters | **Phase 5 (Gate 2)** |
| [`references/SOCIAL_BENCHMARKS.md`](references/SOCIAL_BENCHMARKS.md) | Cross-platform retention benchmarks, Gate 2 pre-publish checklist, and **Phase 6 (`48h` & `7d`) Post-Publish Review Loop** | **Phase 0, 5 & 6** |

---

## Mandatory Two-Gate + Post-Publish Workflow

Never skip or combine gates. Always verify new 3D stages on calibration stills before running a full video render.

### Phase 0: Profile Selection, Source/Dalil Verification, `TREATMENT.md` & Gate 1
1. Pick `--pillar islamic | sejarah | sains` and read its matching profile in `references/profiles/<pillar>.md` + `references/DIRECTOR.md` + `references/STYLE.md`.
2. Verify every date, scientific mechanism, figure, or Qur'an/Hadith citation live from authoritative primary sources (never invent numbers, never rely on unverified claims).
3. Draft the 5-Act narration (`190-255` words, `90-120s` target, Bahasa Indonesia lisan baku-natural, **0-3s Golden Time Hook**, `1.05s` Hush Silence, Binary A/B CTA, zero em-dashes).
4. Write `TREATMENT.md` (all 7 sections, including `SourceCard`/`DalilCard` entries with live URLs or exact surah/hadith numbers).
5. **STOP AT GATE 1:** Present verified sources/dalil, full script, `TREATMENT.md` summary, and asset plan. Wait for explicit user approval before generating audio, images, or video.

### Phase 1–4: Smart Hybrid (`2.5D Depth + 3D Hero`) Production & 4-Gate QA
1. Read `references/TECHNIQUE.md`.
2. **Phase 1 (Audio & Alignment):** Generate VO via `scripts/gemini_tts_gen.py --pillar <pillar>`, align & tighten pacing via `scripts/align_vo.py` (`130-136 WPM`, `0.32s`/`0.48s`/`0.70s`/`1.05s` -> writes `narration.mp3`, `word_pop.json`, `beats.json`, `subtitles_id.srt`), pass `scripts/asr_check.py --min-ratio 0.82`, and render `48 kHz` real-instrument music + foley via `scripts/audio_engine/` (first-time setup: run `python scripts/audio_engine/fetch_instruments.py`).
3. **Phase 2 (`0`-Credit Illustrated Worlds, Depth Maps & Character Sheets):** Generate cinematic narrative backdrops (`bg_*.png`), archival props, and character acting sheets via `scripts/gflow_batch_gen.py` (automatic `0`-credit guard), generate depth maps (`scripts/depth_map_gen.py`) for 2.5D parallax scenes, slice sprites with `scripts/slice_and_key_sprites.py`, and pass **QA Gate 1** visually.
4. **Phase 3 (Remotion Smart Hybrid Assembly & Stills Calibration):** Copy `assets/HubzV6Engine.tsx`, `assets/Hubz3DWorlds.tsx`, and `assets/HubzInvestigationMoves.tsx`; pair rich 2.5D depth-parallax narrative shots (with `<PaperCutSprite3D />` or dignified light/silhouette staging in `islamic` mode) with bespoke 3D PBR Hero stages (`WorldAtmosphere3D` + procedural PBR + 3-pass `LemoPostFX3D`) for technical cutaways, maps, globes, and space physics; add `<SmartKaraokeCaption maxWords={3} />`, zero top-right in-video watermark, and `<Stickman3D pose="lantern" showLantern />` on Act 5. Pass **QA Gate 2** on `6-8` calibration stills, then render full MP4.
5. **Phase 4 (Mix, Broadcast Master & QA Gates 3–4):** Master via `scripts/master_mux.py` (`-14.0 LUFS`, `<= -1.0 dBFS`, `latency=1`), pass **QA Gate 3 (`scripts/qc_pixel_scan.py --video`)** and **QA Gate 4 (`scripts/contact_sheet.py` visual audit of 16–20 settled frames)**.

### Phase 5: Gate 2 Social Kit & Finalization
1. Read `references/PUBLISHING.md` and `references/SOCIAL_BENCHMARKS.md`.
2. Run 4 live Indonesian keyword searches, build the **Keyword Mapping Table**, draft & lint 4-platform metadata using the 2026 Short-Form Caption Standard (`scripts/yt_title_lint.py`, `scripts/ig_caption_lint.py`, `scripts/fb_caption_gen.py --mode <pillar>`, `scripts/tiktok_lint.py`), and plan `--clean` dual thumbnails.
3. **STOP AT GATE 2:** Present the verified MP4, Formal QC report, 18-panel contact sheet, Keyword Mapping Table, 3 title/thumbnail options, and 4-platform captions for explicit approval.
4. After Gate 2 approval: write `publishing/metadata.md`, pass `scripts/qc_pixel_scan.py --metadata`, `scripts/tiktok_lint.py`, and `scripts/fb_caption_gen.py --check`, render & visually inspect dual thumbnails via `scripts/make_thumbnails.py --pillar <pillar> --clean`, and update your local content tracker.

### Phase 6: Post-Publish Review Loop (`48h` & `7d`)
Publish strictly **`1` video/day** at your channel's prime slot and review `48h` / `7d` retention metrics per `references/SOCIAL_BENCHMARKS.md`.
