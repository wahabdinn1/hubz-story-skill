# Third-Party Notices & Attributions

This skill incorporates open-source patterns, tools, and sample manifests under permissive licenses:

1. **Lemo Opuscar (`lemo-opuscar`)**: MIT License
   - Post-processing pipeline architecture (`LemoPostFX3D` / 3-pass GTAO + spiral DoF + Bloom), broadcast mastering pattern (`master_mux.py`), and 48 kHz orchestral audio engine architecture (`scripts/audio_engine/`). See `scripts/audio_engine/LICENSE_MIT_LEMO_OPUSCAR.txt`.
2. **CC0 1.0 Public Domain Audio Sample Packs** (downloaded on demand via `scripts/audio_engine/fetch_instruments.py`)
   - Versilian Studios Chamber Orchestra 2 Community Edition (VSCO2 CE): CC0 1.0
   - Versilian Community Sample Library (VCSL): CC0 1.0
   - Freepats & Salamander Grand Piano: CC0 / CC-BY (see `scripts/audio_engine/assets.json` for exact per-pack metadata)
3. **Short-Form Social Publishing Patterns**: MIT License
   - Platform-native 2026 caption sweet-spots, anti-engagement-bait rules, and objection-killer pinned comment patterns informed by `vyralcontent/content-skills` (MIT) and `rediumvex/social-media-caption-generator-claude` (MIT).
4. **Agent Video Toolkit (`digitalsamba/claude-code-video-toolkit`, Copyright (c) 2024 Digital Samba)**: MIT License
   - Standalone local audio mixer/ducker (`scripts/addmusic.py`), render/motion/loudness QC (`scripts/qc.py`, `scripts/pacing.py`, `scripts/sync_timing.py`, `scripts/win_encoding.py`), SFX sync checker (`scripts/sync_check.py`), and settled-frame visual inspection (`scripts/contact_sheet.py`).
5. **YouTube Agent Skill (`Jakeschincariol/youtube-agent-skill`)**: Open-Source Attribution
   - YouTube title/thumbnail pairing linter (`scripts/yt_title_lint.py`) and audience-retention CSV analyzer (`scripts/yt_retention_audit.py`, adapted with a standalone SRT/VTT parser).
