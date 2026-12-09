---
name: hubz-story-skill
description: >-
  Use when planning, scripting, producing, or reviewing vertical 9:16 3D animated storytelling
  Shorts/Reels (Islamic history, world history, popular science) OR horizontal 16:9 long-form
  YouTube documentaries (14-18 min chaptered duet scripts, ProofClipCard, JourneyHUD, Stickman
  acting, Hubz Signature Thumbnails); when running Gate 1 treatments/blueprints, Gate 2
  metadata/thumbnails, or Phase 6 retention reviews; or when checking adab, primary sources,
  3D PBR staging, broadcast audio, autonomous gflow QC, and multi-platform captions.
---

# Hubz Story Skill (`v1.4.0` · Unified 4-Profile Shorts 9:16 + Long-Form 16:9 Studio)

Produce broadcast-grade vertical (`1080x1920`, `30 fps`) animated storytelling Shorts/Reels AND horizontal (`1920x1080`, `30 fps`) long-form YouTube documentaries from a single self-contained skill. Select **1 Topic Profile** at Phase 0 (`islamic`, `sejarah`, `sains`, or `longform`) while sharing one unified `gflow-cli` (`0`-credit), `gemini-3.8-flash-tts`, `48 kHz` audio, Remotion, and 2026 publishing toolchain.

> **First-Run Setup & Doctor:** On a new machine or when missing tools/keys, run `python .agents/skills/hubz-story-skill/scripts/doctor.py` (checks CLI tools, Python packages, CC0 instruments, and masked `.env` keys with copy-paste install hints), `--init` (creates `.env` + `brand.config.json` from templates without overwriting), `--store-key <KEY_NAME>` (masked secret save; add `--sync-last30days` for `SCRAPECREATORS_API_KEY`), or `--install-instruments`. Never commit secrets or personal channel IDs.

---

## Topic Profile Router (Load ONLY the 1 Active Profile)

| Profile (`--pillar`) | Use For | Load This Profile Guide | Key Differentiator |
|---|---|---|---|
| **`islamic`** | Kisah Nabi, sirah, sejarah peradaban Islam | [`references/profiles/islamic.md`](references/profiles/islamic.md) | **Dalil Verification (`QS.`/`HR.` shahih)**, strict **Adab `0` Prophet faces/bodies**, `<DalilCard />`, `~75%` 2.5D cinematic depth landscapes + `~25%` 3D hero/mascot |
| **`sejarah`** | Sejarah dunia, arkeologi, tragedi bersejarah | [`references/profiles/sejarah.md`](references/profiles/sejarah.md) | **Primary Source + live URL**, `<SourceCard />`, `~70%` 2.5D cinematic depth scenes (dignified archival/monochrome for tragedies) + `~30%` 3D PBR Hero Cutaway |
| **`sains`** | Sains populer, fisika, geologi, antariksa (`9:16`) | [`references/profiles/sains.md`](references/profiles/sains.md) | **Institutional Source + live URL** (`NASA`/`BMKG`/`USGS`/`ICAO`), **Scientific Accuracy Guard**, `~65%` 3D PBR globes/diagrams + `~35%` 2.5D human hooks |
| **`longform`** | Dokumenter / simulasi kebiasaan, uang, sains & sejarah YouTube (`16:9`, `14-18` mnt) | [`references/profiles/longform.md`](references/profiles/longform.md) | **Hybrid 16:9** (`StickmanActor` + per-beat Motion Graphics + literal cutaways + `word_pop.json` triggers + `JourneyHUD` + `ProofClipCard` screenshot asli), max `8-10s` per visual state, `2,150-2,600` kata (`8` bab, `Host:` + `Wanita:` `8-12` baris skeptis), `145-150 WPM`, 4 Arketipe Thumbnail Orisinal Hubz, Obsidian mirror |

---

## Single Source of Truth Numeric Spec (`v1.4.0`: Authoritative Across All Guides)

| Parameter | Locked Standard |
|---|---|
| **Visual Mode** | **Shorts `9:16` (`1080x1920`):** Smart Hybrid (`2.5D Depth Parallax` + `3D PBR Hero Cutaways`): `sejarah`/`islamic` `~70-75%` 2.5D + `~25-30%` 3D PBR; `sains` `~65%` 3D PBR + `~35%` 2.5D; tragedies archival/monochrome; `islamic` `0` Prophet face/body. **Long-Form `16:9` (`1920x1080`):** Hybrid `StickmanActor` + `12-18` literal 0-credit cutaways + per-beat Motion Graphics (`max 8-10s/state`) + `word_pop.json` keyword triggers + `JourneyHUD` + `ProofClipCard` real webpage clippings |
| **Script Length & Language** | **Shorts `9:16`:** `190-255` words · `90-120s` target (`130s` hard max). **Long-Form `16:9`:** `2,150-2,600` words · `14-18` min (`8` chapters, `Host:` + `Wanita:` `8-12` lines across `4-5` scenes, `PRODUCTION_BLUEPRINT.md`, `0` raw digits). Both: Bahasa Indonesia lisan akrab ("teman nongkrong yang riset bareng", zero phonetic leaks, zero em-dashes, zero listicles) |
| **Voice Tempo & Pauses** | **`gemini-3.8-flash-tts`** (`v1beta/interactions` + `speech_metadata.style`): `hubz-id-male` (`id-id-assistant-1`, default), `hubz-id-female` (`id-id-storyteller-1`), `hubz-id-duet` (`Host:`/`Wanita:`, per-turn single-speaker locked timbre) · Shorts: 1-take `--chunk-lines 0` -> **`130-136 WPM`**, routine **`0.32s`**, question **`0.48s`**, hook breath **`0.70s`**, Act 3 Hush **`1.05s`** · Long-form 16:9: **`145-150 WPM`**, tempo tunable via `--atempo`, `style`, or `<short pause>`/`<long pause>` |
| **Narrative Engine** | **Shorts:** 5-Act Curiosity + 2nd-person POV + Detective Pivot + Binary A/B CTA. **Long-Form:** 0-15s Thumbnail-Promise Cold-Open + 2-Path Living Contrast (`Kamu` vs `Wanita:` skeptic) + Indonesian everyday unit translations + Mid-Video Comment Trigger (min `2:30-4:30`) + skeptical objection + `ProofClipCard` + local Indonesian bridge + Pre-Ending Debate & humble peer outro + Single-Pillar discipline (`<1k` subs) |
| **Burned-In Subtitles** | `<SmartKaraokeCaption maxWords={3} maxChars={24} />` (**up to 3 words**, `#FFD700` active highlight, `#1A1A2E` stroke, `gap: 22`) |
| **Audio Broadcast Master** | `48 kHz` real instruments (`scripts/audio_engine/`) -> `scripts/master_mux.py` (**`-14.0 LUFS`**, true peak **`<= -1.0 dBFS`**, `alimiter latency=1`) |
| **Titles & Clean Thumbnails** | **Shorts:** YT=FB Line 1 (`<=45`c ideal, `58` max, `100/100` `yt_title_lint.py`, `0` duration words) · `make_thumbnails.py --clean` (`2-3` words, `0` title overlap, `0` pills). **Long-Form 16:9:** Rotate 5 anti-fatigue title archetypes (`35-54`c, front-loaded subject) + **3-Bet Hubz Signature Thumbnails** (`0` or `2-4` bold words `<=22`c, `0` overlap; default **single-scene** across 4 original Hubz archetypes: X-Ray Organ, Absurd Scale/Rupiah, Lantern Night-Hook ONLY for night/mystery, optional pill-free Contrast Split never consecutive; `>=2` bright/vibrant Bets on daytime topics; strict White-Glove Stickman consistency; ban flat smiles & generic corner badges; pass `160px` Palm Test) |
| **2026 Platform Captions** | **Shorts `9:16`:** Distinct formula per platform (YT `150-300`c SEO · IG `80-200`c DM Share CTA · FB `<=200`c 3-line punch, `0` episode label/`0` tags/`0` URL · TikTok `<=110`c, `<=250` total, lowercase tags · Pinned Comment `> ` blockquote `<=260`c). **Long-Form `16:9`:** YouTube description with Whisper-synced `DAFTAR ISI (CHAPTERS)` (`00:00`, `3-5` words/chapter), `3` clean lowercase hashtags (zero `REFERENSI DATA:` block or medical disclaimer), FB `<=280`c, clean `16:9` 3-Bet thumbs, `> ` Pinned Comment `<=260`c |

---

## Core Reference Guides (Read Only What Your Current Phase Needs)

| Guide | Responsibility | When to Read |
|---|---|---|
| [`references/DIRECTOR.md`](references/DIRECTOR.md) | **Sec 1 [Shared]:** Primary Source & Adab Ethics · **Sec 2-4 [Shorts `9:16` Only]:** 5-Act Curiosity, 0-3s Hook, One Native Move, `TREATMENT.md`, camera grammar | **Phase 0 (Gate 1)** |
| [`references/STYLE.md`](references/STYLE.md) | **Sec 1 [Shared]:** Stickman & `#FFD700`/`#1A1A2E` DNA, `gemini-3.8-flash-tts` · **Sec 2-4 [Shorts `9:16` Only]:** 3D PBR polish, 3D Lantern Mascot, `prompt-recipes.md` | **Phase 0 & Phase 2** |
| [`references/TECHNIQUE.md`](references/TECHNIQUE.md) | **Sec 1 & 5 [Shared]:** `doctor.py`, `gflow_batch_gen.py`, `master_mux.py`, QA Gates 3-4 · **Sec 2-4 [Shorts `9:16`]** · **Sec 6 [Long-Form `16:9`]** | **Phase 1-4** |
| [`references/PUBLISHING.md`](references/PUBLISHING.md) | **Sec 1-4 [Shorts `9:16`]:** Keyword Table, 4-platform captions, `--clean` thumbs · **Sec 5 [Long-Form `16:9`]:** YT Chapters, 3-Bet Hubz Signature Thumbs, Pinned Comment | **Phase 5 (Gate 2)** |
| [`references/SOCIAL_BENCHMARKS.md`](references/SOCIAL_BENCHMARKS.md) | **Sec 1-4 [Shorts `9:16`]** & **Sec 5 [Long-Form `16:9`]**: retention benchmarks, Gate 2 checklists, and **Phase 6 (`48h` & `7d`) Post-Publish Review Loop** | **Phase 0, 5 & 6** |

---

## Mandatory Two-Gate + Post-Publish Workflow

Never skip or combine gates. Always verify new 3D stages on calibration stills before running a full video render.

### Phase 0: Profile Selection, Source/Dalil Verification, `TREATMENT.md` / Blueprint & Gate 1
1. Pick `--pillar islamic | sejarah | sains | longform` and read its matching profile in `references/profiles/<pillar>.md`. For **Shorts `9:16`** (`islamic`, `sejarah`, `sains`), also read `references/DIRECTOR.md` and `references/STYLE.md` in full. For **Long-Form `16:9`** (`longform`), read ONLY `references/DIRECTOR.md` Section 1 (Source & Ethics) and `references/STYLE.md` Section 1 (Shared DNA); do NOT apply Shorts 9:16 narrative/engine sections.
2. Verify every date, scientific mechanism, figure, or Qur'an/Hadith citation live from authoritative primary sources (never invent numbers, never rely on unverified claims). When choosing fresh trending angles, audience myths, or current-event hooks (especially `sains` or `longform`), optionally run the installed `last30days` skill to scan recent 30-day community discussions before locking the hook (never substitute social posts for primary sources or dalil).
3. Draft the narration: `190-255` words (`90-120s`, 5-Act) for Shorts `9:16`, or `2,150-2,600` words (`14-18` min @ `145-150 WPM`, `8` chapters, `Host:` + `Wanita:` `8-12` lines, `0` raw digits) for Long-Form `16:9` (conversational Indonesian storytelling, 2-Stage Comment Magnet CTA, zero em-dashes).
4. Write `TREATMENT.md` (all 7 sections from `DIRECTOR.md` Section 3 with `18-22` unique shots and `130-136 WPM` for Shorts `9:16`) OR `PRODUCTION_BLUEPRINT.md` + Obsidian mirror `Hubz/Ngonten/Script/Longform/<ep-slug>.md` (for Long-Form `16:9`). Before stopping at Gate 1, run deterministic pre-flight checks (never estimate counts manually):
   - Shorts `9:16`: `python scripts/qc_pixel_scan.py --gate1-short projects/season-<N>/<ep>` AND `python scripts/yt_title_lint.py --title "<YT Title>" --thumb "<WORDS>"` (verify subject survives mobile cut & `0` overlap, and named in `0-3s` hook).
   - Long-Form `16:9`: `python scripts/extract_longform_script.py --md <obsidian.md> --out <script.txt>` AND `python scripts/yt_title_lint.py --title "<YT Title>" --thumb "<WORDS>"`.
5. **STOP AT GATE 1:** Present verified sources/dalil, linter results, full script, treatment/blueprint summary, and asset plan. Wait for explicit user approval before generating audio, images, or video.

### Phase 1-4: Smart Hybrid / Long-Form 16:9 Production & 4-Gate QA
1. Read `references/TECHNIQUE.md` (including **Section 6** for `longform` `16:9`).
2. **Phase 1 (Audio & Alignment):** Generate VO via `scripts/gemini_tts_gen.py --pillar <pillar> --preset hubz-id-male --chunk-lines 0` for Shorts (`<=260` words) or speaker-pure chapter chunks + per-chunk RMS matching & chunk-local Whisper alignment for Long-Form (`2,150-2,600` words; use `--preset hubz-id-female` or `--preset hubz-id-duet` for `Host:`/`Wanita:` dialogue; `gemini-3.8-flash-tts` Interactions API with `speech_metadata.style` and `highpass=f=65`, `48 kHz`), align & tighten pacing via `scripts/align_vo.py` (`130-136 WPM` Shorts) or chunk-local Whisper alignment (`145-150 WPM` Long-Form -> writes `narration.mp3`, `word_pop.json`, `beats.json`, `subtitles_id.srt`), pass `scripts/asr_check.py --min-ratio 0.82`, and render `48 kHz` real-instrument music + foley via `scripts/audio_engine/` (respecting the **Audio Warmth Guard**: no sustained notes `> C4` or sharp `sfx.ding(>450 Hz)` on serious/finale beats, plus `3.6 kHz` warmth low-pass; first-time setup: `python scripts/audio_engine/fetch_instruments.py`).
3. **Phase 2 (`0`-Credit Illustrated Worlds, Proof Screenshots & Character Sheets):** Generate cinematic narrative backdrops, archival props/cutaways, and tone-matched character acting sheets (**strictly 0 smiling poses on tragedies**) via `scripts/gflow_batch_gen.py` (automatic `0`-credit guard; optional free cloud backup: `scripts/cf_flux2_gen.py` using Cloudflare Workers AI FLUX.2-klein-4B, `10,000` free Neurons/day, supports `--ref`). **Autonomous Visual QC Loop:** visually inspect every generated PNG via `read_file`; if anatomy, expression, lighting fit, clutter, text artifacts, or `160px` Palm Test fails our bar, silently refine the prompt and regenerate via `gflow-cli` (or `cf_flux2_gen.py --ref`) WITHOUT asking user confirmation (cap `4` tries/asset) until it passes **QA Gate 1**. Generate depth maps (`scripts/depth_map_gen.py`) for Shorts 2.5D parallax OR capture primary-source webpages via `chrome.exe --headless=new` for Long-Form `ProofClipCard`, and slice sprites with `scripts/slice_and_key_sprites.py`.
4. **Phase 3 (Remotion Assembly & 100% All-Shot Stills Calibration):** For Shorts `9:16`, copy `assets/HubzV6Engine.tsx`, `assets/Hubz3DWorlds.tsx`, and `assets/HubzInvestigationMoves.tsx`, enforce **Anti-Monotony Visual Grammar** (`2.5-3.6s/cut` Act 1-2, `>=2` native moves, mid-shot `poseChangedAtSec`, strict `sprite_dims.json` prefix lookup) + smooth-shaded 3D PBR Hero stages + `<SmartKaraokeCaption maxWords={3} />` + `<Stickman3D pose="lantern" showLantern />`. For Long-Form `16:9`, assemble `StickmanActor` + clean 2.5D parallax/cutaways + Motion Graphics + `JourneyHUD` + `ProofClipCard` (avoid CSS `filter: drop-shadow` on sprites and `<svg><pattern>` grids; render with `--concurrency=10 --image-format=jpeg --jpeg-quality=92 --muted --gl=angle`). Pass **QA Gate 2** by visually inspecting calibration stills for **EVERY distinct shot/chapter**, then render full MP4.
5. **Phase 4 (Mix, Broadcast Master & QA Gates 3-4):** Mix via `scripts/addmusic.py` (or custom `48 kHz` mix), master via `scripts/master_mux.py` (`-14.0 LUFS`, `<= -1.0 dBFS`, `latency=1`), pass **QA Gate 3 (`scripts/qc_pixel_scan.py --video <mp4>` AND `scripts/qc.py --render <mp4>` using `--max-still 3 --ignore-bottom-pct 28` for Shorts / `--max-still 8 --ignore-bottom-pct 22` for Long-Form, read-only without `--fix` or `--layout`)**, and pass **QA Gate 4 (`scripts/contact_sheet.py --grid shorts|tiktok|16x9` + optional `--transitions` visual audit against the 9-Point Sheet Checklist in `TECHNIQUE.md`)**.

### Phase 5: Gate 2 Social Kit & Finalization
1. Read `references/PUBLISHING.md` (Sections 1-4 for Shorts `9:16`; **Section 5** for YouTube Long-Form `16:9`) and `references/SOCIAL_BENCHMARKS.md`.
2. For Shorts `9:16`: run 4 live Indonesian keyword searches (optionally supplemented by the `last30days` skill for recent audience phrasing and objection ideas), build the Keyword Mapping Table, draft & lint 4-platform metadata (`yt_title_lint.py`, `ig_caption_lint.py`, `fb_caption_gen.py`, `tiktok_lint.py`; zero `Sumber:`/reference lines in YT Shorts descriptions, `youtubeTags` `<= 480` chars, Pinned Comment `<= 260` chars), and plan `--clean` dual thumbnails. For Long-Form `16:9`: lint the YouTube title & `2-4` word `16:9` thumbnail (`yt_title_lint.py`), build Whisper-synced `DAFTAR ISI (CHAPTERS)` (`3-5` words/chapter, zero `REFERENSI DATA:` or medical disclaimer blocks in captions), `youtubeTags` strictly `<= 480` chars (`sum(len) + 2*(n-1) <= 480`), `> ` blockquote Pinned Comment (`<= 260` chars), and `publishing/kit.json` with populated `thumbnailVariants` (`id`, `label`, `file`, `hook`, `titleIndex`).
3. **STOP AT GATE 2:** Present the verified MP4, Formal QC report, contact sheet, title/thumbnail options, and publishing metadata for explicit approval.
4. After Gate 2 approval: write `publishing/metadata.md` (and `publishing/kit.json` with `thumbnailVariants` + `youtubeTags <= 480` for Long-Form), run applicable linters (including `qc_pixel_scan.py --kit publishing/kit.json`), render & visually inspect thumbnails, and update your local content tracker.

### Phase 6: Post-Publish Review Loop (`48h` & `7d`)
Publish strictly **`1` video/day** at your channel's prime slot and review `48h` / `7d` retention metrics per `references/SOCIAL_BENCHMARKS.md`.
