---
name: hubz-story-skill
description: >-
  Use when planning, scripting, producing, or reviewing vertical 9:16 3D animated storytelling
  Shorts/Reels (Islamic history, world history, popular science) OR horizontal 16:9 long-form
  YouTube documentaries (11-13 min chaptered duet simulation scripts, HubzCharacter3D rooms +
  HubzWhiteboardCard, ProofClipCard, Hubz Signature Thumbnails); running Gate 1
  treatments/blueprints, Gate 2 metadata/thumbnails, or Phase 6 retention reviews; or checking
  adab, primary sources, 3D PBR staging, broadcast audio, autonomous gflow QC, and
  multi-platform distribution across YouTube, Instagram, Facebook, and TikTok.
---

# Hubz Story Skill (`v1.7.0` · Unified 4-Profile Shorts 9:16 + Long-Form 16:9 Studio)

Produce broadcast-grade vertical (`1080x1920`, `30 fps`) animated storytelling Shorts/Reels AND horizontal (`1920x1080`, `30 fps`) long-form YouTube documentaries from a single self-contained skill. Select **1 Topic Profile** at Phase 0 (`islamic`, `sejarah`, `sains`, or `longform`) while sharing one unified `gflow-cli` (`0`-credit), `gemini-3.8-flash-tts`, `48 kHz` audio, Remotion, and 2026 publishing toolchain.

> **First-Run Setup & Doctor:** On a new machine or when missing tools/keys, run `python .agents/skills/hubz-story-skill/scripts/doctor.py` (checks CLI tools, Python packages, CC0 instruments, and masked `.env` keys with copy-paste install hints), `--init` (creates `.env` + `brand.config.json` from templates without overwriting), `--store-key <KEY_NAME>` (masked secret save; add `--sync-last30days` for `SCRAPECREATORS_API_KEY`), or `--install-instruments`. Never commit secrets or personal channel IDs.

---

## Topic Profile Router (Load ONLY the 1 Active Profile)

| Profile (`--pillar`) | Use For | Load This Profile Guide | Key Differentiator |
|---|---|---|---|
| **`islamic`** | Kisah Nabi, sirah, sejarah peradaban Islam | [`references/profiles/islamic.md`](references/profiles/islamic.md) | **Dalil Verification (`QS.`/`HR.` shahih)**, strict **Adab `0` Prophet faces/bodies**, `<DalilCard />`, Smart Hybrid (`~75%` 2.5D + `~25%` 3D PBR) |
| **`sejarah`** | Sejarah dunia, arkeologi, tragedi bersejarah | [`references/profiles/sejarah.md`](references/profiles/sejarah.md) | **Primary Source + live URL**, `<SourceCard />`, **Full-3D Parable** (`100%` Native Three.js, `0` credits) OR Smart Hybrid (`~70%` 2.5D + `~30%` 3D PBR; archival/monochrome tragedies) |
| **`sains`** | Sains populer, fisika, geologi, antariksa (`9:16`) | [`references/profiles/sains.md`](references/profiles/sains.md) | **Institutional Source + live URL** (`NASA`/`BMKG`/`USGS`/`ICAO`), **Full-3D Parable** (`100%` Native Three.js, `0` credits) OR Smart Hybrid (`~65%` 3D PBR + `~35%` 2.5D) |
| **`longform`** | Dokumenter / simulasi kebiasaan, tubuh, sains & sejarah YouTube (`16:9`, `11-13` mnt) | [`references/profiles/longform.md`](references/profiles/longform.md) | **Quality-First 3D + Kinetic Cutaways (`~75-85%` 3D rooms & diegetic 3D data + `~10-15%` 2D visual/graph cutaways `4-7s` max, `0` bullet slides)**, `1,350-1,650` kata (`3-4` Mini-Mystery Arcs, `25-35%` dialog `hubz-id-cast`, `<= 34` kata/baris, `8` bab, `122-134 WPM`), Bet A 3D Split-Focus, Obsidian mirror |

---

## Single Source of Truth Numeric Spec (`v1.7.0`: Authoritative Across All Guides)

| Parameter | Locked Standard |
|---|---|
| **Visual Mode** | **Shorts `9:16` (`1080x1920`):** Default **Full-3D Parable (`100%` Native Three.js, `0` credits)** with `HubzCharacter3D.tsx` + `LemoPostFX3D` (Full Cinema Quality) for character stories/parables, OR **Smart Hybrid (`2.5D` + `3D PBR`)** (`islamic`/archival tragedies). **Long-Form `16:9` (`1920x1080`):** **Quality-First 3D + Kinetic Cutaway Hybrid (`~75-85%` 3D living rooms & diegetic 3D data/X-Ray/stacks + `~10-15%` short `4-7s` 2D `<HubzWhiteboardCard kind="visual" />` / `<HubzDataSketch />` / `<ProofClipCard />`)**, banning PowerPoint bullet slides (`split`/`items`), keeping Full Cinema Quality on Hooks (`0-30s`), Hero cutaways & Climax while speeding laptop renders via `createCelGradientMap()`, `warmUmberShade()`, frozen static shadows & unmounting `<ThreeCanvas>` on 2D beats (`max 8-10s/state`, `0` blank stalls, `0` 60s silent outro slides) |
| **Script Length & Language** | **Shorts `9:16`:** `190-290` words · `90-129s` target (`130s` hard max). **Long-Form `16:9`:** `1,350-1,650` words · `11-13` min (`3-4` Mini-Mystery Arcs, `8` chapters, `25-35%` multi-cast dialogue across `Aji:` + `Cindy:`/`Pak Joko:`/`Ibu:`/`Sari:`, `<= 34` words/line hard cap, `PRODUCTION_BLUEPRINT.md`, `0` raw digits). Both: Bahasa Indonesia lisan akrab (*obrolan warkop*, zero phonetic leaks, zero em-dashes, zero listicles) |
| **Voice Tempo & Pauses** | **`gemini-3.8-flash-tts`** (`v1beta/interactions` + `speech_metadata.style`): `hubz-id-male` (`id-id-assistant-1`, default), `hubz-id-male-young` (`id-id-podcaster-1`), `hubz-id-female` (`id-id-storyteller-1`), `hubz-id-duet` (`Host`/`Aji`/`Pak Joko` -> `id-id-assistant-1`, `Wanita`/`Cindy`/`Sari`/`Ibu` -> `id-id-storyteller-1`), and **`hubz-id-cast`** (`Host`/`Pak Joko`/`Petugas`=`id-id-assistant-1`, `Aji`/`Pria2`=`id-id-podcaster-1`, `Wanita`/`Cindy`/`Sari`=`id-id-storyteller-1`, `Ibu`=`id-id-tutor-1`; auto-tunes `id-id-podcaster-1` for lively conversational banter). Always write per-role emotional contrast & act-by-act pacing in `--director-note` (`S2-11` benchmark) and verify expressive multi-cast VO with `asr_check.py --whisper-model large-v3-turbo`. **Shorts (`190-290` words):** use 1-take `--chunk-lines 0` (`hubz-id-male` solo, `hubz-id-duet` when female character speaks, or `hubz-id-cast` when 2 distinct male roles or `Ibu` speak; `0` multi-mood chunk scripts). `align_vo.py`: **`130-136 WPM`** (`0.32-0.42s` routine, `0.48s` question, `0.70s` hook, `1.05s` Act 3 Hush). **Long-Form (`1,350-1,650` words):** **`122-134 WPM`** chapter chunks + RMS match + `extract_lipsync.py` |
| **Narrative Engine** | **Shorts:** `V10` Tekotok Flowing Dialogue (`0.1s` dialogue/clash open, `55-75%` `hubz-id-cast` banter on parables or `35-55%` dignified dialogue on solemn `--preset hubz-id-male` dramas, `0.6-1.5s` timed silence, quotable closing punchline, light cross-episode callbacks) + Trojan Horse `70:30` / Named-Character 3D Parable Arc. **Long-Form:** 27-33s Spoiler-Free Paradox Hook + **3-4 Chained Mini-Mystery Loops** (flawed protagonist hits backlash -> tight science payoff -> opens next anomaly) + `25-35%` `Aji`/`Cindy` live banter + Indonesian Scale + Double Chekhov's Gun (`1` prop + `1` number) + Mid-Video Confessional + Research Detour + Ticking-Clock Climax + Observational/RCT Nuance + 3 Morning Actions + Single-Pillar (`<1k` subs) |
| **Burned-In Subtitles** | **Shorts `9:16` (`<HubzCaptionID />`):** DP semantic `2-4` word chunking (protects prepositions/compounds/vocatives) + numeral display (`2026`, `27.000`, `3,57`, `14`) + `#FFD426` active highlight (fallback `<SmartKaraokeCaption maxWords={3} maxChars={24} />`). **Long-Form `16:9` (`buildIndonesianLongformChunks` + `<HubzCaptionLongformID />`):** Opsi A Calm Documentary Phrase Mode (`6-10` words / `<= 64` chars, natural Indonesian clauses, zero per-word karaoke jump, compact non-narrator speaker pill, `bottomPx={24}` strictly inside `HubzWhiteboardCard` `bottomSafePx >= 110`) |
| **Audio Broadcast Master** | `48 kHz` real instruments (`scripts/audio_engine/`) + realistic foley/SFX (`earshot` into `audio/sfx/*.wav` + `sfx_events.json`) -> `scripts/addmusic.py` -> `scripts/master_mux.py` (**`-14.0 LUFS`**, true peak **`<= -1.0 dBFS`**, `alimiter latency=1`) |
| **Titles & Clean Thumbnails** | **Shorts:** YT=FB Line 1 (`<=45`c ideal, `58` max, `100/100` `yt_title_lint.py`, `0` duration words) · **3-Bet `9:16` Hubz Signature Shorts Thumbnails** (`make_thumbnails.py --shorts-card` on clean subtitle-free 3D renders in `raw_thumbs/`: `2-4` bold white/gold words + optional crimson ribbon/cyan subline in `9:16` upper safe zone; `make_thumbnails.py --clean` for 2.5D Hybrid; `0` title overlap, `0` pills, pass `160px` mobile Palm Test). **Long-Form `16:9`:** Front-loaded time-challenge/habit titles (`38-58`c, `0` emoji, `0` listicles) + **3-Bet Hubz Signature Thumbnails** led by **Bet A: 3D Time-Challenge Split-Focus (`48%` left huge timeframe+object+tilted red stamp ribbon, `52%` right native 3D `HubzCharacter3D` Indonesian scene)** + Bet B/C from X-Ray Organ / Absurd Scale / Lantern Night-Hook (`>=2` bright/warm Bets on daytime topics; bottom-right `20% x 18%` clear; pass `160px` Palm Test) |
| **2026 Platform Captions** | **Shorts `9:16`:** Distinct formula per platform (YT `150-300`c SEO, `People & Blogs`, `6-8` clean tags · IG `80-200`c DM Share CTA · FB `<=200`c 3-line punch, `0` episode label/`0` tags/`0` URL · TikTok `<=110`c, `<=250` total, lowercase tags · Pinned Comment `> ` casual `<=200`c, hard max `260`c). **Long-Form `16:9`:** YouTube description with transparent fiction-from-research note, Whisper-synced `DAFTAR ISI (CHAPTERS)` (`8` chapters, `3-5` words each), `📚 SUMBER RISET` DOI list (no 60s silent video outro!), `3-5` clean lowercase hashtags, FB `<=280`c, clean `16:9` 3-Bet thumbs, `> ` Pinned Comment `<=260`c |

### Hard Anti-Textbook Voice Lock (Applies to ALL Scripts, Captions & First Comments)
Write spoken Indonesian like a sharp friend explaining something over coffee (*obrolan warkop*), NEVER like a Wikipedia essay or school textbook. Read `references/DIRECTOR.md` Sections `1B` (**Official 7 Storytelling Patterns Catalog** for Shorts & Longform) and `1C` (**Gold Voice Benchmarks**). Both `scripts/qc_pixel_scan.py` (`--script`, `--gate1-short`, `--metadata`, `--kit`, `--tone casual|solemn`) and `scripts/gemini_tts_gen.py` (pre-TTS Gate 1 preflight) enforce clean voice automatically:
- **Contextual Voice & Register Calibration (Baca Ambience, Peran & Intonasi, benchmark `S2-09 V7`):** Selalu baca suasana adegan, peran pembicara, dan intonasi VO alih-alih memukul rata semua kalimat menjadi slang atau semua menjadi bahasa buku:
  1. **Dialog & Reaksi (`Aji`, `Sari`, `Pak Joko`, `Cindy`):** percakapan lisan wajar sesuai karakter dan situasi (`nggak`, `cuma`, `doang`, `kok bisa`, `aja`, `udah`).
  2. **Narator & Blok Bukti Sains/Sejarah (`30%`):** bahasa lisan standar yang jernih seperti `S2-09 V7` (`menunjuk`, `mengangkat`, `melipat`, `mengetuk`, `mengalirkan`, `mengunci`), dan **pertahankan istilah ilmiah/teknis yang presisi** (`memuai`, `gravitasi`, `orbit lonjong`, `fase REM`, `noradrenalin`, `kekar kolom`, `medan magnet`, `mengembang mengunci sambungan`). Jangan mengencerkan istilah ilmiah jadi slang paksaan (`mulur memanjang`, `ngalirin`, `ngunci`, `nyobek`, `nunjuk`, `ngangkat`, `tewasin`, `nyepetin`).
  3. **Jalur Sejarah Khidmat / Tragedi (`S2-15`, `S2-17`, `S2-20`):** bahasa Indonesia manusiawi, tenang, dan bermartabat (`akan`, `memisahkan`, `membuktikan`, `menewaskan`, `menyalakan`) tanpa slang dan tanpa komedi.
  - **Ban & Swap:** `menyesap`/`menyeruput`/`meneguk` -> `minum`, `membentang` -> `luas`/`panjang`, `menyandarkan punggung` -> `nyender` (ONLY against a vertical surface like a wall or chair) or `rebahan` (on flat grass, mat, or bed), `mengernyit`/`mengerutkan dahi`/`mengerutkan kening` -> `heran`/`bingung`, `berkapasitas` -> `yang muat`, `bermigrasi` -> `pindah pelan-pelan`, `merontokkan` -> `gugur`/`rontok`, `memancarkan pijar` -> `menyala`, `terlindungi` -> `aman dijaga`, `gawai`/`ponsel` -> `HP`, `pindai QRIS`/`memindai` -> `scan QRIS`, `Ia` -> `dia` (casual parables), `membeku` -> `berhenti`.
- **Physical & Causal Sanity Check:** Every action verb and object reference must obey real-world physics and scene continuity (never `nyender di rumput`, never `ngecat landasan di ruang peta`, never `buka gambar desain` while claiming the ship has `tanpa gambar desain`, never call the same optical part `lensa segede ini` then `lensa sempit` one line later).
- **Ban & Swap:** `merupakan` -> `itu` · `sehingga` -> `jadinya`/`sampai` · `namun` -> `tapi` · `yakni`/`yaitu` -> drop or name directly · `tersebut` -> `itu`/`tadi` · `oleh karena itu` -> `makanya` · `mengalami peningkatan/penurunan` -> `naik`/`turun`/`melonjak` · `berdasarkan penelitian/studi` -> put journal/agency on visual `SourceCard`, speak naturally in VO · `hal ini disebabkan` -> `soalnya`/`gara-gara` · `bukan X melainkan Y` -> plain contrast.
- **First / Pinned Comment Test:** Never lecture or repeat stats/numbers from the video. Bad: *"Setelah paper 2024 ditarik dan survei memperluas zona inti hampir 4 kali lipat, karya leluhur sangat luar biasa."* Good: *"Jujur dulu aku juga sempat percaya ini piramida sih. Pas tahu aslinya malah lebih keren dari dongengnya. Kamu tim mana?"*

### Hard 3D Asset Craft, Anti-Clipping & Science Fidelity Lock (Applies to ALL 3D & Hybrid Shots)
Never ship lazy primitive-box assets, buried characters, mismatched 2D backdrops in Full-3D, or abstract placeholder science diagrams:
- **100% Native 3D Cohesion (Full-3D Parable Mode):** Keep Full-3D Parable stages **100% native Three.js/R3F** (matching `S2-09`; NEVER paste 2D AI images behind 3D stickmen). Research real architecture/interiors via `search_web` first, then build authentic 3D props (balustrades, niches, 3D hills/clouds/mountains, shelves, microscopes, framed elevation boards with zero colliding beams).
- **Zero Character Sinking / Clipping (`HubzCharacter3D` Bounds):** Feet `y=0`, hips `y=0.72`, torso `y=0.82..1.54`, head `y=1.78..2.22` (head `r=0.36`, `pak-joko` brim `r=0.55`).
  - Foreground clearance: tables/props in front of characters stay `y <= 0.88`, OR stage at `dz >= 0.55` oblique/`3/4`/OTS.
  - Background clearance: `backPropZ + backPropDepth/2 <= charZ - 0.55` so stepped bases never swallow legs.
  - Pair spacing & action clearance: `dx >= 0.85` (bare heads) and `dx >= 1.00` (with wide-brim `pak-joko` hat); `pat-shoulder` hand height `y >= 0.24`; keep all speaking characters inside `9:16` horizontal bounds.
- **Literal VO-to-Action Lock:** Whenever VO narrates a physical action (`pulling`, `knocking`, `touching`, `patting`, `sweeping`), trigger that exact action (`pull-stone`, `knock-stone`, `touch-stone`, `pat-shoulder`, `sweep`) so hands reach the actual 3D prop; never leave arms idle with only a sweat drop.
- **Zero Primitive-Box Hero Assets & Zero Stacked Overhang:** Never build iconic subjects (temples, rockets, satellites, refrigerators, planes, trains, ships) from `1-3` bare `Box`/`Cylinder`/`Cone` primitives. Use sculpted `ExtrudeGeometry`, `LatheGeometry`, `TubeGeometry`, flush recessed details, and procedural PBR (`map+normalMap+roughnessMap`). On stacked tiers/domes, enforce `upperDiameter <= lowerWidth` and `upperDiameter <= lowerDepth`.
- **Literal Context-Grounded Science Dioramas:** Seat upper structures flush (`0` air gap) on a dark bedrock pedestal tilted ~`rotY = -0.22`, keep sky-dome seams behind camera, frame cutaway + outflow inside `9:16` horizontal margins, and animate seepage/flow with translucent droplets or flow dashes (never stiff solid blue ruler bars, abstract colored rings in a void, unlabeled dark blocks, giant center plaques, or recycled static shots).
- **Hard-Reject Gate (Phase 3 Calibration):** Run `scripts/qc_pixel_scan.py --audit-3d <remotion/src>` AND `scripts/calibrate_stills.py --ep-dir <ep> --keep-stills` covering 100% of VO lines and all 4 high-risk 3D zones against the 5-Point Visual Defect Gate (`STYLE.md` Sec 3.5) BEFORE full render. Fix any defect and re-calibrate.
- **Installed Three.js Companion Skills (`threejs-*`, r186 / R3F 9.8 / gltf-transform 4.5):** Consult `threejs-performance`, `threejs-react-three-fiber`, `threejs-asset-pipeline`, `threejs-lighting`, `threejs-materials`, and `threejs-geometry` alongside `TECHNIQUE.md`.

### Hard Clarity-First, Pre-Code Visual Spec & Pre-Render Audit Lock
1. **Clarity-First Gate 1:**
   - Every line, title, caption, and pinned comment must pass a one-read cause-and-effect test (who acts, what happens, why), with zero riddles (`Demi 90 Detik?`, `landasan malam`). Lock clarity FIRST, apply casual phrasing AFTER, and cut facts that do not move the story forward.
   - A clear plain title beats a higher `yt_title_lint.py` score caused by a vague riddle.
   - **Speaker tag separation:** narrator action and direct character speech never share an untagged line (`Aji melipat tripodnya. Ini dari debu komet apa?` -> split narrator line + `Aji: ...`, or reported speech).
   - Read the full script top to bottom as a cold viewer before Gate 1 and fix any line needing prior context.
2. **Pre-Code Visual Detail Spec + Full-Size Hero Check:**
   - Before writing 3D code, write `## Spesifikasi Detail Visual Per Shot` in `TREATMENT.md` (and Obsidian mirror) using a 5-column table: `Shot | Sumber & Arah Cahaya (keyDir + mood) | Orientasi, Engsel & Kontak Hero Prop | Pose/Anatomi Karakter & Gerak Benda | Minimal 3 Detail Latar Mikro`.
   - Author new roles, costumes, and gender details natively inside `assets/HubzCharacter3D.tsx`, never as pasted episode-local patches.
   - Render every new hero asset and character close-up at full `1080x1920` (or `1920x1080`) via `calibrate_stills.py --keep-stills` and inspect via `read_file` for shadow direction, hinge/text orientation, joint/seated contact, and background richness.
3. **Pre-Render Audio & Motion Audit:**
   - Run `python .agents/skills/hubz-story-skill/scripts/prerender_audit.py --ep-dir <ep>` before full MP4 render and fix every failure: zero split-syllable stutters, consistent 4s BGM RMS floor, zero consecutive dead-air slots `< -32 dBFS` in `final_mix.wav`, VO present and dominant (`vo_env_corr >= 0.45`, `music_env_corr <= 0.70`), and smooth `talkBlend` speech gestures.
4. **Trojan Horse 70:30 Story-First Lock (`Shorts 9:16`, Benchmark `S2-09 V7`):**
   - Enforce **~65-70% human drama, friction, escalation, and karma : ~30-35% technical proof** (`max 5-7` tight explanation lines placed at the climax AFTER character conflict makes the viewer want the answer).
   - Cap each Short at **max `3` core numbers** (extra stats go on `SourceCard` or `TREATMENT.md`), alternate `8-13` word beats with **short `2-5` word punch lines** (*"Tidak ada mendung. Tidak ada gerimis."*), and close with an **action callback mirroring the opening gesture**.
   - On solemn tragedies (`S2-15`, `S2-17`, `S2-20`), replace social mockery with **real-time human dilemma and mounting stakes** (`0` comedy, `0` smiles).

---

## Core Reference Guides (Read Only What Your Current Phase Needs)

| Guide | Responsibility | When to Read |
|---|---|---|
| [`references/DIRECTOR.md`](references/DIRECTOR.md) | **Sec 1 [Shared]:** Primary Source & Adab Ethics · **Sec 2-4 [Shorts `9:16` Only]:** 5-Act Curiosity, 0-3s Hook, One Native Move, `TREATMENT.md`, camera grammar | **Phase 0 (Gate 1)** |
| [`references/STYLE.md`](references/STYLE.md) | **Sec 1 [Shared]:** Stickman & `#FFD700`/`#1A1A2E` DNA, `gemini-3.8-flash-tts` · **Sec 2-4 [Shorts `9:16` Only]:** 3D PBR polish, 3D Lantern Mascot, `prompt-recipes.md` | **Phase 0 & Phase 2** |
| [`references/TECHNIQUE.md`](references/TECHNIQUE.md) | **Sec 1 & 5 [Shared]:** `doctor.py`, `gflow_batch_gen.py`, `master_mux.py`, QA Checks 3-4 · **Sec 2-4 [Shorts `9:16`]** · **Sec 6 [Long-Form `16:9`]** | **Phase 1-4** |
| [`references/PUBLISHING.md`](references/PUBLISHING.md) | **Sec 1-4 [Shorts `9:16`]:** Keyword Table, 4-platform captions, 3-Bet `9:16` `--shorts-card` (or Smart Hybrid `--clean`) thumbs · **Sec 5 [Long-Form `16:9`]:** YT Chapters, 3-Bet Hubz Signature Thumbs, Pinned Comment | **Phase 5 (Gate 2)** |
| [`references/SOCIAL_BENCHMARKS.md`](references/SOCIAL_BENCHMARKS.md) | **Sec 1-4 [Shorts `9:16`]** & **Sec 5 [Long-Form `16:9`]**: retention benchmarks, Gate 2 checklists, and **Phase 6 (`48h` & `7d`) Post-Publish Review Loop** | **Phase 0, 5 & 6** |

---

## Mandatory Two-Gate + Post-Publish Workflow

Never skip or combine gates. Always verify new 3D stages on calibration stills before running a full video render. **Approval Gates (`Gate 1`, `Gate 2`)** require an explicit STOP and user approval; **Internal QA Checks (`QA Check 1-4`)** run automatically during Phases 2-4 without waiting for user input.

### Phase 0: Profile Selection, Source/Dalil Verification, `TREATMENT.md` / Blueprint & Gate 1
1. **Select profile & guides:** Pick `--pillar islamic | sejarah | sains | longform` and read `references/profiles/<pillar>.md`.
   - **Shorts `9:16`:** Also read `references/DIRECTOR.md` and `references/STYLE.md` in full.
   - **Long-Form `16:9`:** Read ONLY `DIRECTOR.md` Section 1 (`1`, `1B`, `1C`) and `STYLE.md` Section 1; skip Shorts `9:16` engine rules.
2. **Research Vault & Primary Sources:** Check `Hubz/Ngonten/Research/_INDEX.md` in Obsidian first. Verify every date, mechanism, stat, or `QS.`/`HR.` dalil live against primary sources (never substitute social posts for primary sources; optionally run `last30days` for fresh community angles). Save new research into `Hubz/Ngonten/Research/<Subfolder>/`, store PNGs in `Research/assets/` (`../assets/...`), and register in `_INDEX.md`.
3. **Draft Narration:** `190-290` words (`90-129s`, `V10` Tekotok Flowing Dialogue / 3D Parable `55-75%` banter or `35-55%` solemn dialogue) for Shorts `9:16`, or `1,350-1,650` words (`11-13` min @ `122-134 WPM`, `3-4` Mini-Mystery Arcs, `8` chapters, `0` raw digits) for Long-Form `16:9` (zero em-dashes, anti-extremist nuance).
4. **Build Blueprint & Run Gate 1 Linters:** Author `TREATMENT.md` (7 sections + `18-22` shots for Shorts) OR `PRODUCTION_BLUEPRINT.md` + Obsidian mirror `Hubz/Ngonten/Script/Longform/<ep-slug>.md` (for Long-Form), complete `## Spesifikasi Detail Visual Per Shot`, do a cold Clarity-First read, then run:
   - Shorts `9:16`: `python scripts/qc_pixel_scan.py --gate1-short projects/season-<N>/<ep>` AND `python scripts/yt_title_lint.py --title "<YT Title>" --thumb "<WORDS>"`
   - Long-Form `16:9`: `python scripts/extract_longform_script.py --md <obsidian.md> --out <script.txt>` AND `python scripts/yt_title_lint.py --title "<YT Title>" --thumb "<WORDS>"`
5. **STOP AT GATE 1:** Present verified sources/dalil, linter output, full script, treatment/blueprint, and asset plan. Wait for explicit user approval before generating audio or visuals.

### Phase 1-4: Production Pipeline & 4 Internal QA Checks
1. **Read Technical Spec:** Read `references/TECHNIQUE.md` (include **Section 6** for `longform` `16:9`).
2. **Phase 1 (Audio & Alignment):**
   - **VO Generation:** Run `scripts/gemini_tts_gen.py --pillar <pillar> --preset <preset> --chunk-lines 0` for Shorts (`190-290` words; `hubz-id-male`, `hubz-id-male-young`, `hubz-id-duet`, or `hubz-id-cast` when 2 male roles or `Ibu` speak) or chapter chunks with RMS matching for Long-Form (`1,350-1,650` words; `gemini-3.8-flash-tts`, `highpass=f=65`, `48 kHz`).
   - **Alignment & Lip-Sync:** Align via `scripts/align_vo.py` (`130-136 WPM` Shorts) or chunk-local Whisper (`122-134 WPM` Long-Form -> `narration.mp3`, `word_pop.json`, `beats.json`, `subtitles_id.srt`), run `scripts/extract_lipsync.py` -> `lip_sync.json`, and pass `scripts/asr_check.py --min-ratio 0.82`.
   - **Score & Foley:** Render `48 kHz` real-instrument music + fast UI/whiteboard micro-SFX via `scripts/audio_engine/` (respecting Audio Warmth Guard: no sustained notes `> C4` or shrill `sfx.ding(>450 Hz)` on serious/finale beats + `3.6 kHz` warmth low-pass; first run: `audio_engine/fetch_instruments.py`), and use `earshot make` / `earshot build` for realistic diegetic foley, impacts, and ambience into `audio/sfx/*.wav` wired via `audio/sfx_events.json` (reserve `--listen`, `describe`, and `sheet --detail low` for hero SFX or final audits to avoid repeated CPU CLAP loads).
3. **Phase 2 (3D Staging, `0`-Credit Art & Proof Captures + QA Check 1):**
   - **Full-3D Parable Shorts (`9:16`):** Skip 2D `gflow`; build native `HubzCharacter3D` presets, custom 3D props, and `Hubz3DWorlds` stages.
   - **Smart Hybrid Shorts (`9:16` `islamic`/archival):** Run `scripts/gflow_batch_gen.py` (backup `scripts/cf_flux2_gen.py`), `depth_map_gen.py`, and `slice_and_key_sprites.py` (`0` smiles on tragedies).
   - **Long-Form (`16:9`):** Prepare CC0 `.glb` Indonesian room sets + optional `ProofClipCard` screenshots via `scripts/capture_proofs.py`.
   - **QA Check 1:** Inspect every generated PNG/proof via `read_file` and regenerate silently (cap `4` tries) until clean.
4. **Phase 3 (Remotion Assembly & QA Check 2):**
   - **Full-3D Parable Shorts (`9:16`):** Copy `HubzCharacter3D.tsx`, `HubzCaptionID.tsx`, `Hubz3DWorlds.tsx`, wire 30fps `lip_sync.json` gated to `talkRanges` (smooth `talkBlend`), and obey the Hard 3D Asset Craft Lock.
   - **Smart Hybrid Shorts (`9:16`):** Copy `HubzV6Engine.tsx`, `Hubz3DWorlds.tsx`, `HubzCaptionID.tsx`, `HubzInvestigationMoves.tsx`, enforce `2.5-3.6s/cut` Act 1-2, `>=2` native moves, `sprite_dims.json` prefix lookup, and `<Stickman3D pose="lantern" showLantern />` finale.
   - **Long-Form (`16:9`):** Combine native 3D Indonesian rooms & diegetic 3D data (`~75-85%`, `<HubzDataStack3D />`, X-Ray, Cutaway; Quality-First hero/hook/climax) + short kinetic 2D cutaways (`~10-15%`, `4-7s` max hold, `0` bullet slides: `<HubzWhiteboardCard kind="visual" | "callout" | "timeline" | "custom" />` + `gflow` metaphor art / `<HubzDataSketch />` / `<ProofClipCard />`, unmounting `<ThreeCanvas>`, frame-0 visibility, `checkWhiteboardReadTime(texts, holdSec).ok`, `HubzCaptionLongformID` `Opsi A` phrases). Render with `--concurrency=8 --image-format=jpeg --jpeg-quality=90 --muted --gl=angle`.
   - **QA Check 2 (Mandatory Before Full Render):** Run `scripts/prerender_audit.py --ep-dir projects/<dir>`, `scripts/qc_pixel_scan.py --audit-3d projects/<dir>/remotion/src`, and `scripts/visual_cost_manifest.py --ep-dir projects/<dir>` (tracks new-asset build workload & reuse planning only; never strip 3D quality). Then run `python .agents/skills/hubz-story-skill/scripts/calibrate_stills.py --ep-dir projects/<dir> --keep-stills` to generate VO-labeled sheets + full-size stills for 100% of VO lines and all 4 risk zones, inspect via `read_file` against the 5-Point Visual Defect Check, and fix defects before full render.
5. **Phase 4 (Mix, Mastering & QA Checks 3-4):**
   - **Mix & Verify:** Mix via `scripts/addmusic.py --speech audio/narration.mp3 -m audio/music.wav --duck --voice-pocket --low-end-guard --events audio/sfx_events.json -o audio/final_mix.wav` (uses `asplit`; never write manual `sidechaincompress` graphs), then re-run `prerender_audit.py --ep-dir <ep>` (`vo_env_corr >= 0.45`, `music_env_corr <= 0.70`).
   - **Master:** Run `scripts/master_mux.py` (`-14.0 LUFS`, `<= -1.0 dBFS`, `latency=1`).
   - **QA Check 3:** Run `scripts/qc_pixel_scan.py --video <mp4>` AND `scripts/qc.py --render <mp4>` (`--max-still 3 --ignore-bottom-pct 28` for Shorts; `--max-still 8 --ignore-bottom-pct 22` for Long-Form; read-only).
   - **QA Check 4:** Run `scripts/contact_sheet.py --grid shorts|tiktok|16x9` AND mandatory 100% line-by-line `scripts/contact_sheet.py <mp4> --vo-audit --beats remotion/src/beats.json -o out/vo_audit.png` (+ optional `--transitions`), verifying every line via `read_file` against the 9-Point Sheet Checklist.

### Phase 5: Gate 2 Social Kit & Finalization
1. **Read Publishing Guide:** Load `references/PUBLISHING.md` (Sections 1-4 Shorts; Section 5 Long-Form; Section 6 distribution) and `references/SOCIAL_BENCHMARKS.md`.
2. **Prepare Metadata & 3-Bet Thumbnails:**
   - **Shorts `9:16`:** Run 4 live Indonesian keyword searches (plus optional `last30days`), fill the Keyword Mapping Table, lint 4-platform metadata (`yt_title_lint.py`, `ig_caption_lint.py`, `fb_caption_gen.py`, `tiktok_lint.py`; zero `Sumber:` lines in YT description, `youtubeTags <= 480` chars, `> ` Pinned Comment `<= 260` chars), and render 3-Bet `9:16` thumbnails via `make_thumbnails.py --shorts-card` (or `--clean`).
   - **Long-Form `16:9`:** Lint title & `2-4` word `16:9` thumb (`yt_title_lint.py`), build Whisper-synced `DAFTAR ISI (CHAPTERS)` (`3-5` words each, zero disclaimer blocks), enforce `youtubeTags <= 480` chars and `> ` Pinned Comment `<= 260` chars, populate `publishing/kit.json` (`thumbnailVariants`), and render 3-Bet `16:9` thumbnails (`make_thumbnails.py`) before Gate 2.
3. **STOP AT GATE 2:** Present verified MP4, Formal QC report, audit sheets, 3-Bet thumbnail previews, titles, and draft metadata for approval.
4. **Finalize:** Lock chosen thumbnail Bet, write final `publishing/metadata.md` + `publishing/kit.json`, run `qc_pixel_scan.py --kit publishing/kit.json`, and update local content tracker.

### Phase 6: Post-Publish Review Loop (`48h` & `7d`)
Publish strictly **`1` video/day** at your channel's prime slot and review `48h` / `7d` retention metrics per `references/SOCIAL_BENCHMARKS.md`.
