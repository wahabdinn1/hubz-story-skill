# hubz-story-skill

A self-contained, agent-ready production skill for building vertical **9:16 3D PBR animated storytelling Shorts & Reels** (`1080x1920`, `30 fps`, `-14.0 LUFS` broadcast audio) across **3 modular topic profiles** in a single unified codebase:

| Profile (`--pillar`) | Focus | Verification & Guardrails |
|---|---|---|
| **`islamic`** | Kisah Nabi, Sirah & Islamic History | Verified **Dalil (`QS.` / `HR.` shahih)**, strict **Adab `0` Prophet face/body depiction**, `<DalilCard />`, non-phonetic spelling check |
| **`sejarah`** | World History, Archaeology & Historical Tragedies | **Primary Source Verification + live URL**, `<SourceCard />`, thematic Stickman wardrobe, tragedies in dignified **archival/monochrome 3D PBR** |
| **`sains`** | Popular Science, Physics, Geology & Space | **Institutional Source Verification + live URL** (`NASA`, `ESA`, `NOAA`, `USGS`, `ICAO`, `BMKG`, `PVMBG`), **Scientific Accuracy Guard**, 3D cutaway/map/macro scenes |

---

## Highlights

- **100% Real 3D PBR Worlds (`assets/Hubz3DWorlds.tsx`):** Procedural PBR textures, `PMREM` IBL sky dome, 3-pass `LemoPostFX3D` (`GTAOPass` baked on opaque geometry only before depth-tested sprite compositing -> zero AO boxes on transparent sprites), expressive 2D `<PaperCutSprite3D />`, and a calm 3D lantern mascot finale (`<Stickman3D pose="lantern" showLantern />`).
- **3-Word Smart Karaoke Captions (`assets/HubzV6Engine.tsx`):** `<SmartKaraokeCaption maxWords={3} maxChars={24} />` with auto-fit font sizing, Gold `#FFD700` active highlight, and `#1A1A2E` stroke.
- **Broadcast 48 kHz Audio Pipeline:** Gemini 2.5 Flash TTS (`scripts/gemini_tts_gen.py`), Whisper `large-v3-turbo` waveform-aware dual onset/offset RMS aligner (`scripts/align_vo.py`), ASR gate (`scripts/asr_check.py`), real CC0 orchestral sampler + foley (`scripts/audio_engine/`), and two-pass `-14.0 LUFS` + `192 kHz` `alimiter latency=1` muxer (`scripts/master_mux.py`).
- **2026 Short-Form Publishing & Clean Thumbnails:** Platform-native caption rules (distinct formula per platform for YouTube Shorts, Instagram Reels, Facebook Reels, and TikTok), Objection-Killer Pinned Comment (`> ` blockquote format), `--clean` dual thumbnail generator (`16:9` + `9:16`), and **5 bundled linters** (`qc_pixel_scan.py`, `yt_title_lint.py`, `ig_caption_lint.py`, `fb_caption_gen.py`, `tiktok_lint.py`) + `contact_sheet.py`.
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

### 1. Configure Local Branding (Optional)
```bash
cp brand.config.example.json brand.config.json
```
Edit `brand.config.json` (gitignored) with your channel handles, playlists, brand colors, and optional content tracker path.

### 2. Download CC0 48 kHz Orchestral Instruments (One-Time Setup)
The repository stays lightweight (`< 200 KB`) by excluding the raw audio sample library (`scripts/audio_engine/instruments/`). Fetch the free CC0 sample packs once on your machine:

```bash
python scripts/audio_engine/fetch_instruments.py
```

### 3. Environment Variables (`.env` in your project workspace)
```env
GEMINI_API_KEY=your_gemini_api_key
```
Required CLI tools on `PATH`: `python >= 3.10`, `node >= 20`, `ffmpeg` / `ffprobe`, and optional `gflow-cli` for `0`-credit image generation.

---

## Repository Layout

```text
hubz-story-skill/
├── SKILL.md                        # Unified 3-profile router & Single Source of Truth spec
├── brand.config.example.json       # Public channel config template (copy -> brand.config.json)
├── evals/
│   └── evals.json                  # 3 cross-profile evaluation prompts (islamic, sejarah, sains)
├── references/
│   ├── profiles/
│   │   ├── islamic.md              # Dalil verification, 0-face Adab, DalilCard
│   │   ├── sejarah.md              # Primary Source + URL, archival 3D PBR for tragedies
│   │   └── sains.md                # Institutional Source + URL, Scientific Accuracy Guard
│   ├── DIRECTOR.md                 # 5-Act Curiosity, Detective Pivot, 0-3s Hook, TREATMENT.md
│   ├── STYLE.md                    # Visual DNA, 3D PBR polish, 3-word karaoke, Mascot finale
│   ├── TECHNIQUE.md                # End-to-end audio, Whisper alignment, Remotion & QA Gates
│   ├── PUBLISHING.md               # 2026 4-platform captions, Pinned Comment, --clean thumbs
│   ├── SOCIAL_BENCHMARKS.md        # Cross-platform retention rubric & Phase 6 48h/7d loop
│   └── prompt-recipes.md           # Character sheet, prop & environment generation prompts
├── assets/
│   ├── Hubz3DWorlds.tsx            # 3D PBR atmosphere, procedural PBR, 3-pass LemoPostFX3D
│   ├── HubzV6Engine.tsx            # Core engine, SmartKaraokeCaption (3-word), SourceCard
│   └── HubzInvestigationMoves.tsx  # Forensic evidence cards & map reveals
└── scripts/
    ├── gemini_tts_gen.py           # Gemini 2.5 Flash TTS (--pillar islamic|sejarah|sains)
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
    └── audio_engine/               # 48 kHz real-instrument sampler, sfx & CC0 fetcher
```

---

## License & Attributions

Released under the [MIT License](LICENSE). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for MIT/CC0 open-source component attributions.
