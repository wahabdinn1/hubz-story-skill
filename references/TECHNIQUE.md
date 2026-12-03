# Hubz Story v6: Portable Engineering & Production Toolchain (`TECHNIQUE.md`)

Technical reference for Phases 1-4 (after Gate 1 approval). All new v6 scripts resolve paths dynamically from `__file__`, current working directory, or environment variables (`HUBZ_WORKSPACE_ROOT`, `GFLOW_EXE`, `MUSE2API_URL`, `MUSE2API_KEY`) with **zero hardcoded user paths**.

---

## 1. Environment & Tooling Discovery

- **Python venv:** `<workspace>/claude-code-video-toolkit/.venv/Scripts/python.exe` (Windows) or `.venv/bin/python` (macOS/Linux), containing `numpy`, `scipy`, `soundfile`, `soxr`, `numba`, `whisper`, `PIL`, `torch`, `transformers`, `safetensors`.
- **Video toolkit:** `<workspace>/claude-code-video-toolkit/tools/` (`addmusic.py`, `qc.py`, `contact_sheet.py`, `sync_check.py`).
- **Skill scripts:** `<workspace>/.agents/skills/hubz-story-skill/scripts/`
  - `_paths.py` · `gemini_tts_gen.py` · `asr_check.py` · `master_mux.py` · `gflow_batch_gen.py` · `muse_media_gen.py` · `depth_map_gen.py` · `slice_and_key_sprites.py` · `qc_pixel_scan.py` · `make_thumbnails.py` · `fb_caption_gen.py`
  - `audio_engine/` (`sampler.py`, `pluck.py`, `sfx.py`, `fetch_instruments.py`, `instruments/` CC0 sample packs).
- **Asset providers:**
  - Primary (`0` credits): `gflow-cli` (`Nano Banana 2.1`, hardcoded `--model nano2 -n 1` inside `gflow_batch_gen.py` with automatic credit-drop abort).
  - Optional secondary / `i2v` B-roll: local `muse2api` (`MUSE2API_URL` + `MUSE2API_KEY` in `.env`, default `http://127.0.0.1:18610`).
- **Windows UTF-8 Rule:** Write JSON/Markdown/TXT with Python `encoding="utf-8"` (never PowerShell 5.1 `Set-Content -Encoding UTF8` which inserts a UTF-8 BOM).

---

## 2. Phase 1: VO, Whisper Alignment, ASR Gate & Real-Instrument Audio (`48 kHz`)

1. Save clean Indonesian spoken script (*lisan baku-natural*, zero em-dashes) to `projects/season-<N>/<ep>/script.txt`.
2. **Primary VO (`charon-cinema` default `1.02x`, natural pauses preserved):**
   ```powershell
   python .agents/skills/hubz-story-skill/scripts/gemini_tts_gen.py `
     --script projects/season-<N>/<ep>/script.txt --out projects/season-<N>/<ep>/audio/narration_raw.mp3 `
     --pillar sejarah --preset charon-cinema --chunk-lines 6 --pause-after "2:1.2,10:1.8" `
     --director-note "<emotional & pacing arc>"
   ```
   *(Pass `--pillar sejarah` or `--pillar sains` to match narrator tone; `--pause-after` takes 1-based integer line numbers `line:sec`.)*
3. **Whisper `large-v3-turbo` Alignment & Waveform-Aware Trim (`scripts/align_vo.py`):**
   ```powershell
   python .agents/skills/hubz-story-skill/scripts/align_vo.py `
     --ep-dir projects/season-<N>/<ep> --hook-line 2 --question-lines 4,13 --hush-line 9 --target-wpm 133
   ```
   Pads `0.6s` silence on both sides before transcribing (`language="id"`, `word_timestamps=True`), maps back to `script.txt` via `difflib.SequenceMatcher`, scans actual audio RMS energy on **BOTH onset and offset**, tightens inter-line pauses/tempo to the Single Source of Truth (**`130-136 WPM`**, `0.32s`/`0.48s`/`0.70s`/`1.05s`), applies `12-18ms` micro-fades, and writes `audio/narration.mp3`, `remotion/src/word_pop.json`, `remotion/src/beats.json`, and `out/subtitles_id.srt`.
4. **ASR Verification Gate (`--min-ratio 0.82`):**
   ```powershell
   python .agents/skills/hubz-story-skill/scripts/asr_check.py `
     --script projects/season-<N>/<ep>/script.txt --word-pop projects/season-<N>/<ep>/remotion/src/word_pop.json --min-ratio 0.82
   ```
   Confirm `ASR_CHECK_PASS`.
5. **Real-Instrument 48 kHz Score & Micro-SFX (`scripts/audio_engine/`):**
   - Cached CC0 packs (`vsco2ce` + `vcsl` + `freepats`) load from `scripts/audio_engine/instruments/`. Always verify every instrument key against `instruments/index.json` verbatim before authoring the Music Cue Map (e.g., use `guitar_nylon` for sampled acoustic guitar, `frame_drum` variant `'large'`, `timpani`, `cellos`, `contrabass`, `violins`, `harp`).
   - Available `sfx.py` helpers (`SR = 48000`): `t_(d)`, `env(n_or_d, fade_in, fade_out)`, `env_exp(d, tau)`, `bp/lp/hp`, `noise(d)`, `brown(d)`, `norm(x)`, `click`, `clack`, `crash`, `whoosh(d, v)`, `creak`, `thump`, `step`, `ding(f)`, `pop`, `rumble`, `ignite`, `roar`, `heartbeat`, `add(buf, x, at, gain, pan)`.
   - Write `music.wav` (`48 kHz` stereo `PCM_16` with `S.room(raw_mix, size=0.62, mix=0.22)`) and `sfx_events.json` (`10-14` synced foley hits).

---

## 3. Phase 2: Guarded Assets, AI Depth Maps & 2D-CC Slicing

1. **Verify `gflow` credit balance first (`gflow credits user`), then generate painted worlds & character sheets (`gflow_batch_gen.py`):**
   ```powershell
   python .agents/skills/hubz-story-skill/scripts/gflow_batch_gen.py --manifest projects/season-<N>/<ep>/art_raw/manifest.json
   ```
   - Automatically checks Flow credit balance before generation, right after the first newly created image, and at completion (`CREDIT_CHARGE_ABORT` exit `2` if any credit is deducted).
2. **Generate local 3D Depth Maps (`Depth Anything V2`, `0` credits, ~4s/image after cache):**
   ```powershell
   python .agents/skills/hubz-story-skill/scripts/depth_map_gen.py `
     --input projects/season-<N>/<ep>/remotion/public/art/bg_giza_dusk.png `
     --out projects/season-<N>/<ep>/remotion/public/art/bg_giza_dusk_depth.png --sigma 6.0
   ```
   - Inspect every generated `*_depth.png` visually: foreground should read bright white (`200-255`), midground medium gray, distant sky/horizon near black (`0-30`).
3. **Optional `muse2api` B-Roll `i2v` or Backup `t2i`/`i2i`:**
   ```powershell
   python .agents/skills/hubz-story-skill/scripts/muse_media_gen.py `
     --mode i2v --ref projects/season-<N>/<ep>/art_raw/bg_vesuvius.jpg `
     --prompt "Slow cinematic volcanic ash rising, subtle camera push, painterly charcoal-ink watercolor style" `
     --duration 5 --size 9:16 --out projects/season-<N>/<ep>/remotion/public/video/broll_vesuvius.mp4
   ```
   - Automatically base64-encodes local `--ref` images to Data URLs (satisfying `muse2api` SSRF rules) and conforms output MP4 to deterministic `30 fps` CFR (`yuv420p`) for Remotion `<OffthreadVideo>`.
4. **2D-CC Sprite Slicing & QA Gate 1:**
   ```powershell
   python .agents/skills/hubz-story-skill/scripts/slice_and_key_sprites.py --config projects/season-<N>/<ep>/art_raw/slice_config.json
   ```
   - Visually inspect BOTH `inspect/*_props_sheet.png` and `inspect/*_anim_sheets.png` before coding scenes.

---

## 4. Phase 3: Remotion `HubzV6Engine.tsx` & Calibration

Copy `assets/HubzV6Engine.tsx` from **this skill folder** into `projects/season-<N>/<ep>/remotion/src/`:

- **Preload Rule:** Call `useSpriteTextures(TEXTURE_NAMES)` **outside** `<ThreeCanvas>` and gate `{allLoaded && <ThreeCanvas>}`.
- **Deterministic Rendering Mandate:** Zero `Math.random()`, `Date.now()`, or mutable frame state.
- **Core v6 Hybrid Components & Prop Signatures:**
  - **100% Real 3D PBR Stages (Recommended Default for All Season 2 Shots):** Combine `assets/Hubz3DWorlds.tsx` (`<WorldAtmosphere3D preset="..." />` + `useProceduralPBRTextures(...)` + bespoke episode 3D stage geometry in `<Ep>World3DStages.tsx` + `<LemoPostFX3D enableAO aoSamples={8..12} enableDof dofSamples={16..24} />`) with `<PaperCutSprite3D />` characters. `LemoDofAOScenePass` runs a 3-pass split (opaque 3D world -> GTAO multiply on opaque world ONLY -> depth-tested composite of transparent `PaperCutSprite3D`/scrolls/particles -> anti-bleed Spiral DoF + Bloom + OutputPass) guaranteeing zero rectangular AO boxes and zero background AO bleed on white stickman heads. Optional fallback for legacy painted depth shots: `<LivingMultiplaneWorld25D />`.
  - **2D Fallback Backdrop:** `<PanoramicBackdrop3D radius={18} height={22.0} y={2.6} />` + `<MatchedGround3D opacity={0.22..0.30} />` + `<DepthLayer3D />`.
  - **Y-Billboard 2D Character for 3D Shots:** `<BillboardSprite3D texture aspect height position camPos flipX? scaleY? emissiveBoost? castShadow? />` (always faces `camPos` deterministically around Y).
  - **Standard 2D Plane Actors:** `<AnimatedWalkActor3D />` (`calcStrideSpeed()` + `walkXAt()`), `<AnimatedActingActor3D />` (`poseChangedAtSec`, `voAmp`), `<PropOrSilhouette3D />`.
  - **Environmental Motion & Atmospheric FX (30 fps):** `<CameraRig3D pos lookAt fov? shakeAmp? rollDeg? driftAmp? />`, `<WindSwayMesh3D />`, `<LivingFlame3D baseLock={0.68..0.76} />`, `<AnimatedFXSprite3D />`, `<SunbeamsFX color? opacity? />`, `<WindDustFX />`, `<RollingMist3D />`, `<SmoothRain3D />`, `<LivingSmoke3D />`, `<DriftingLeaves3D />`, `<SoftMercyMotes3D />`, `<ForegroundParallax3D />`.
  - **Post-Processing & Transitions:** `<CinemaPostFX3D focus? aperture? maxCoc? bloomStrength? bloomThreshold? bloomRadius? enableDof? />` (lightweight 2.5D default), **`assets/Hubz3DWorlds.tsx`** (`<WorldAtmosphere3D preset="desert-monument"|"volcanic-ash"|"deep-monochrome"|"abyss-ocean"|"cosmic-void"|"clean-editorial" />` with `PMREM` IBL + Sky Backlight Dome + `FogExp2` + `2048px` 3-point rig + mist, `<LemoPostFX3D />` MIT port of `lemo-opuscar/core/three/post.js` with `MSAA 4x HalfFloat` + `GTAOPass` + anti-bleed spiral DoF + `UnrealBloomPass` + linear grade/grain, `useProceduralPBRTextures`, `<Stickman3D />`, `<SteppedMasonryPyramid3D />`, `<PaperCutSprite3D />` for 2.5D scissor-cut margin + footlight cast shadow, and `<SepiaArchivalGradeOverlay />` for toned silver-sepia archival shots), `<SceneTransitionOverlay cues={SceneTransitionCue[]} />`, `<CinemaFinishOverlay />`.
  - **Season 2 Overlays:** `<SourceCard pillar="sejarah"|"sains" source detail startSec endSec note? topPx? />`, `<SmartKaraokeCaption words={WORD_POP} accentWords={ACCENT_WORDS} maxWords={3} maxChars={24} bottomPx={320} />` (**default 3-word karaoke phrase caption** with auto-fit `54px/48px/44px`, `gap: 22`, `#FFD700` active highlight & `#1A1A2E` outline — never splitting across punctuation or `>=0.35s` pauses; legacy 1-word `<WordPopCaption />` kept for fallback), `<BrandWatermarkOverlay />` (do NOT render inside video).
- **Animation Clocks, Stride Calibration & UI Motion:**
  - Keep character sprites on **twos (`12 fps`)**, camera/parallax/shaders/particles on **ones (`30 fps`)**.
  - Walk/run cadence: `9-10 fps` solemn, `12 fps` standard walk (`strideRatio ~0.65`), `14-16 fps` urgent jog (`strideRatio ~1.05`). Feet slide backward -> raise `vx` or lower `cycleFps`; feet ski forward -> lower `vx`.
  - UI/card motion: use `spring()` or eased bezier with clamp (linear strictly for continuous pans); combine opacity + translateY + scale over `15-20` frames entrance and `8-10` frames exit.
- **Calibration, Depth Gate & QA Gate 2:** Render `8-10` calibration stills (including start + end of 2.5D depth-mesh arcs AND every custom 3D cutaway/map shot) via `--browser-executable=<cached chrome-headless-shell.exe>` (avoids re-downloading 107 MB when `node_modules` is a Windows junction), inspect visually, fix any flaw (e.g., buried 3D river geometry or tight camera framing), then render full MP4.

---

## 5. Phase 4: Audio Mix, Broadcast Mastering (`master_mux.py`) & QA Gates 3-4

1. Mix VO + `music.wav` + `sfx_events.json` via `addmusic.py --music-volume 0.24 --duck --duck-ratio 2.5 --duck-attack 40 --duck-release 650` (or custom 48 kHz stereo `mix.wav`).
2. **Broadcast Mastering (`master_mux.py`, MIT pattern from `lemo-opuscar/core/render/mux.sh`):**
   ```powershell
   python .agents/skills/hubz-story-skill/scripts/master_mux.py `
     --video projects/season-<N>/<ep>/out/raw.mp4 `
     --audio projects/season-<N>/<ep>/audio/final_mix.wav `
     --out projects/season-<N>/<ep>/out/<ep>-v6-final.mp4 --fps 30
   ```
   - Runs two-pass linear `loudnorm` (`-14.0 LUFS` / `TP -1.2`) + `192 kHz` 4× oversampled `alimiter` with **`latency=1`** (compensates 10 ms look-ahead so SFX stay frame-exact) + automatic up-to-3× AAC true-peak guard (`<= -1.0 dBFS`) + WAV header truncation check.
3. **Burned-In Subtitle `.srt` Naming:** Because captions are burned into the video, name any exported subtitle file `subtitles_id.srt` (never identical to `<ep>-v6-final.mp4`) so desktop players do not render duplicate captions.
4. **Reading-Time Sanity Check:** Every on-screen evidence card or infographic text block must remain fully readable for at least `max(1.5, non_space_chars / 15 + 1.5)` seconds.
5. **QA Gate 3:** `python .agents/skills/hubz-story-skill/scripts/qc_pixel_scan.py --video <mp4>` (pass `--ignore-sec` only for verified intentional full-black transitions) -> `QC_CHECK_PASS`.
6. **QA Gate 4:** `contact_sheet.py <mp4> -o <out.png> --at "<16_to_20_timestamps>" --cols 4` -> visual audit of every panel before Gate 2.
