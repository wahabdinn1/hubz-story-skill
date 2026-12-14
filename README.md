# hubz-story-skill

A self-contained, agent-ready production skill for building vertical **9:16 3D PBR animated storytelling Shorts & Reels** (`1080x1920`, `30 fps`) AND horizontal **16:9 long-form YouTube documentaries** (`1920x1080`, `14-18` min, `-14.0 LUFS` broadcast audio) across **4 modular topic profiles** in a single unified codebase:

| Profile (`--pillar`) | Focus | Verification & Guardrails |
|---|---|---|
| **`islamic`** | Kisah Nabi, Sirah & Islamic History (`9:16`) | Verified **Dalil (`QS.` / `HR.` shahih)**, strict **Adab `0` Prophet face/body depiction**, `<DalilCard />`, non-phonetic spelling check |
| **`sejarah`** | World History, Archaeology & Historical Tragedies (`9:16`) | **Primary Source Verification + live URL**, `<SourceCard />`, thematic Stickman wardrobe, tragedies in dignified **archival/monochrome 3D PBR** |
| **`sains`** | Popular Science, Physics, Geology & Space (`9:16`) | **Institutional Source Verification + live URL** (`NASA`, `ESA`, `NOAA`, `USGS`, `ICAO`, `BMKG`, `PVMBG`), **Scientific Accuracy Guard**, 3D cutaway/map/macro scenes |
| **`longform`** | YouTube Long-Form Habits, Finance, Science & History (`16:9`, `14-18` min) | **Hybrid 16:9** (`StickmanActor` + Motion Graphics + `JourneyHUD` + `ProofClipCard` live Chrome screenshots), `8` chapters (`2,100-2,600` words, `Host:`/`Wanita:` duet `145-155 WPM`), 4 Hubz Signature Thumbnail Archetypes, autonomous `0`-credit `gflow` visual QC |

---

## Highlights

- **100% Real 3D PBR Worlds & Full-3D Bezier Stickman Cast (`assets/Hubz3DWorlds.tsx`, `assets/HubzCharacter3D.tsx`):** Procedural PBR textures, `PMREM` IBL sky dome, 3-pass `LemoPostFX3D` (`GTAOPass` on opaque geometry + depth-tested transparent compositing with Pass 3 background guard), pure-black 3D Quadratic Bezier stickman limbs (`CurvedStickLimb`) with choreographed `dt` acting and 30fps RMS+Indonesian vowel lip-sync (`scripts/extract_lipsync.py`), plus `<PaperCutSprite3D />` and `<Stickman3D pose="lantern" showLantern />`.
- **Indonesian Semantic Subtitles & Numeral Display (`assets/HubzCaptionID.tsx`, `assets/HubzV6Engine.tsx`):** `<HubzCaptionID />` DP 2-4 word Indonesian phrase splitter (protects prepositions, compound pairs, and vocatives) with automatic spoken-number-to-numeral conversion (`2026`, `27.000`, `3,57`, `14`) and `#FFD426` active highlight, alongside `<SmartKaraokeCaption maxWords={3} maxChars={24} />`.
- **Broadcast 48 kHz Audio Pipeline:** Gemini 3.8 Flash TTS (`scripts/gemini_tts_gen.py` via `v1beta/interactions` with locked `hubz-id-male`, `hubz-id-female`, and `hubz-id-duet` presets), Whisper `large-v3-turbo` waveform-aware dual onset/offset RMS aligner (`scripts/align_vo.py`), ASR gate (`scripts/asr_check.py`), real CC0 orchestral sampler + foley (`scripts/audio_engine/`), and two-pass `-14.0 LUFS` + `192 kHz` `alimiter latency=1` muxer (`scripts/master_mux.py`).
- **2026 Short-Form & Long-Form Publishing:** Platform-native short-form caption rules (YouTube Shorts, Instagram Reels, Facebook Reels, TikTok), YouTube long-form packaging (short `DAFTAR ISI` chapters, `3` clean hashtags, zero reference/disclaimer walls in captions, clean `16:9` 3-Bet thumbnails), Objection-Killer Pinned Comment (`> ` blockquote `<= 260` chars), `--clean` dual thumbnail generator, and **5 bundled linters** (`qc_pixel_scan.py`, `yt_title_lint.py`, `ig_caption_lint.py`, `fb_caption_gen.py`, `tiktok_lint.py`) + `contact_sheet.py`.
- **Two-Gate Human-in-the-Loop Workflow:** Strict Gate 1 (verified sources + `TREATMENT.md` + script approval before rendering) and Gate 2 (4-Gate QA + contact sheet + 4-platform metadata approval before finalizing thumbnails/publishing).

---

## Quick Installation

Clone directly into your coding agent's skills directory:

```bash
# Workspace-local (Antigravity, Codex, Cursor, Claude Code)
git clone https://github.com/<your-username>/hubz-story-skill.git .agents/skills/hubz-story-skill

# Global Claude Code user skills
git clone https://github.com/<your-username>/hubz-story-skill.git ~/.claude/skills/hubz-story-skill

# Global cross-runtime skills (Codex / Gemini CLI / Copilot CLI)
git clone https://github.com/<your-username>/hubz-story-skill.git ~/.agents/skills/hubz-story-skill
```

> **Windows Tip (Zero-Drift Development):** Clone once into `web-projects/hubz-story-skill`, then link it into any workspace with a native Directory Junction (no admin required):
> ```cmd
> mklink /J ".agents\skills\hubz-story-skill" "C:\path\to\web-projects\hubz-story-skill"
> ```

### 1. Run Environment Doctor & Initialize Config
Run the stdlib-only setup checker first to verify CLI tools (`python`, `node`, `ffmpeg`, `gflow`, `chrome`, `yt-dlp`), Python packages, CC0 instruments, and API keys:
```bash
python scripts/doctor.py
python scripts/doctor.py --init
```
`--init` creates `<workspace>/.env` (from `.env.example`) and `brand.config.json` (from `brand.config.example.json`) without ever overwriting existing files.

### 2. Store API Keys Safely (Values Never Printed)
Store keys via hidden prompt or stdin instead of pasting secrets into chat:
```bash
python scripts/doctor.py --store-key GEMINI_API_KEY
python scripts/doctor.py --store-key SCRAPECREATORS_API_KEY --sync-last30days
```
`--sync-last30days` writes `SCRAPECREATORS_API_KEY` to both `<workspace>/.env` and `~/.config/last30days/.env` (with credit-saving backfill defaults).

### 3. Download CC0 48 kHz Orchestral Instruments (One-Time Setup)
The repository stays lightweight (`< 200 KB`) by excluding the raw audio sample library (`scripts/audio_engine/instruments/`). Fetch the free CC0 sample packs once on your machine:

```bash
python scripts/doctor.py --install-instruments
```
Required CLI tools on `PATH`: `python >= 3.10` (`>= 3.12` recommended for `last30days`), `node >= 20`, `ffmpeg` / `ffprobe`, plus optional `gflow-cli` (`0`-credit image gen), `chrome` (`ProofClipCard` captures), and `yt-dlp` (`last30days` YouTube research).

---

## Repository Layout

```text
hubz-story-skill/
├── SKILL.md                        # Unified 4-profile router & Single Source of Truth spec
├── .env.example                    # Public env template for required & optional API keys
├── brand.config.example.json       # Public channel config template (copy -> brand.config.json)
├── evals/
│   └── evals.json                  # 4 cross-profile evaluation prompts (islamic, sejarah, sains, longform)
├── references/
│   ├── profiles/
│   │   ├── islamic.md              # Dalil verification, 0-face Adab, DalilCard
│   │   ├── sejarah.md              # Primary Source + URL, archival 3D PBR for tragedies
│   │   ├── sains.md                # Institutional Source + URL, Scientific Accuracy Guard
│   │   └── longform.md             # 16:9 YouTube documentary, ProofClipCard, JourneyHUD, duet VO
│   ├── DIRECTOR.md                 # 5-Act Curiosity, Detective Pivot, 0-3s Hook, TREATMENT.md
│   ├── STYLE.md                    # Visual DNA, 3D PBR polish, 3-word karaoke, Mascot finale
│   ├── TECHNIQUE.md                # End-to-end audio, Whisper alignment, Remotion, long-form & QA Gates
│   ├── PUBLISHING.md               # 2026 4-platform Shorts + YouTube Long-Form chapters & thumbs
│   ├── SOCIAL_BENCHMARKS.md        # Cross-platform retention rubric & Phase 6 48h/7d loop
│   └── prompt-recipes.md           # Character sheet, prop & environment generation prompts
├── assets/
│   ├── Hubz3DWorlds.tsx            # 3D PBR atmosphere, procedural PBR, 3-pass LemoPostFX3D
│   ├── HubzV6Engine.tsx            # Core engine, SmartKaraokeCaption (3-word), SourceCard
│   └── HubzInvestigationMoves.tsx  # Forensic evidence cards & map reveals
└── scripts/
    ├── doctor.py                   # Stdlib-only environment audit, --init, --store-key & setup helper
    ├── extract_longform_script.py  # Obsidian long-form .md -> TTS script.txt extractor & pre-TTS linter
    ├── capture_proofs.py           # Portable Chrome --headless=new ProofClipCard webpage screenshotter
    ├── gemini_tts_gen.py           # Gemini 3.8 Flash TTS (--pillar islamic|sejarah|sains|longform)
    ├── align_vo.py                 # Whisper large-v3-turbo + stdlib WAV RMS aligner
    ├── asr_check.py                # ASR verification gate
    ├── gflow_batch_gen.py          # 0-credit batch image generator with credit-drop abort
    ├── slice_and_key_sprites.py    # Chroma-key + 2D-CC BFS sprite sheet slicer
    ├── depth_map_gen.py            # Depth Anything V2 map generator (fallback 2.5D)
    ├── muse_media_gen.py           # Optional local image/i2v adapter
    ├── master_mux.py               # Two-pass -14 LUFS + 192 kHz latency=1 limiter muxer
    ├── qc_pixel_scan.py            # 1 fps video anomaly scanner + metadata contract linter
    ├── contact_sheet.py            # Multi-panel settled frame visual audit sheet
    ├── make_thumbnails.py          # Dual 16:9 + 9:16 generator (--clean, --bg2, --stat-badge)
    ├── yt_title_lint.py            # YouTube title + thumbnail anti-duplication scorer
    ├── ig_caption_lint.py          # Instagram Reels feed-window & keyword linter
    ├── fb_caption_gen.py           # Facebook Reels caption generator/validator
    ├── tiktok_lint.py              # TikTok REACH, Triple Mention & lowercase tag linter
    ├── visual_cost_manifest.py     # Previs 3.7 per-line visual cost manifest (beats.json + visual_plan.json)
    └── audio_engine/               # 48 kHz real-instrument sampler, sfx & CC0 fetcher
```

---

## License & Attributions

Released under the [MIT License](LICENSE). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for MIT/CC0 open-source component attributions.
