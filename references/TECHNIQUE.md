# Hubz Story (`v1.8.0`): Portable Engineering & Production Toolchain (`TECHNIQUE.md`)

Technical reference for Phases 1-4 (after Gate 1 approval). All bundled scripts resolve paths dynamically from `__file__`, current working directory, or environment variables (`HUBZ_WORKSPACE_ROOT`, `GFLOW_EXE`, `MUSE2API_URL`, `MUSE2API_KEY`) with **zero hardcoded user paths**.

---

## 1. Environment & Tooling Discovery

- **Python venv (self-contained):** Create `<workspace>/.venv` via `pip install -r .agents/skills/hubz-story-skill/requirements.txt` (preferred; `doctor.py` auto-detects `<workspace>/.venv`, then `hubz-story-skill/.venv`, and falls back to `<workspace>/claude-code-video-toolkit/.venv` if already present). Contains `numpy`, `scipy`, `soundfile`, `soxr`, `numba`, `whisper`, `PIL`, plus optional `torch`, `transformers`, `safetensors` for depth maps, and optional `earshot[listen,images]` in `.venv` for local 48 kHz realistic foley/SFX generation and CLAP/AudioSet audio auditing (`doctor.py` checks it as optional).
- **Environment Doctor & Setup (`scripts/doctor.py`):** Stdlib-only preflight checker and setup helper (`python .agents/skills/hubz-story-skill/scripts/doctor.py [--json | --init | --store-key <NAME> [--sync-last30days] | --install-instruments]`). Audits `python`, `node`, `ffmpeg`, `ffprobe`, `gflow`, `chrome`, `yt-dlp`, `uv`, Python packages, CC0 instruments, and masked `.env` API keys (never prints secret values).
- **Skill scripts (100% self-contained in `<workspace>/.agents/skills/hubz-story-skill/scripts/`):**
  - `_paths.py` · `win_encoding.py` · `doctor.py` · `extract_longform_script.py` · `extract_lipsync.py` · `capture_proofs.py` · `gemini_tts_gen.py` · `align_vo.py` · `asr_check.py` · `addmusic.py` · `master_mux.py` · `prerender_audit.py` · `visual_cost_manifest.py` · `calibrate_stills.py` · `gflow_batch_gen.py` · `cf_flux2_gen.py` · `muse_media_gen.py` · `depth_map_gen.py` · `slice_and_key_sprites.py` · `hubz_cutaway_reel.py` · `qc.py` · `qc_pixel_scan.py` · `sync_check.py` · `sync_timing.py` · `pacing.py` · `contact_sheet.py` · `make_thumbnails.py` · `fb_caption_gen.py` · `yt_title_lint.py` · `yt_retention_audit.py` · `ig_caption_lint.py` · `tiktok_lint.py`
  - `audio_engine/` (`sampler.py`, `pluck.py`, `sfx.py`, `fetch_instruments.py`, `instruments/` CC0 sample packs).
- **Asset providers:**
  - Primary (`0` credits): `gflow-cli` (`Nano Banana 2.1`, hardcoded `--model nano2 -n 1` inside `gflow_batch_gen.py` with automatic credit-drop abort).
  - Optional free cloud backup (`10,000` Neurons/day): `scripts/cf_flux2_gen.py` using Cloudflare Workers AI `@cf/black-forest-labs/flux-2-klein-4b` (Apache-2.0, supports `t2i` and up to 4 `--ref` images via `CLOUDFLARE_ACCOUNT_ID` + `CLOUDFLARE_API_TOKEN`).
  - Optional secondary / `i2v` B-roll: local `muse2api` (`MUSE2API_URL` + `MUSE2API_KEY` in `.env`, default `http://127.0.0.1:18610`).
- **Windows UTF-8 Rule:** Write JSON/Markdown/TXT with Python `encoding="utf-8"` (never PowerShell 5.1 `Set-Content -Encoding UTF8` which inserts a UTF-8 BOM).

---

## 2. Phase 1: VO, Whisper Alignment, ASR Gate & Real-Instrument Audio (`48 kHz`) `[Shorts 9:16 Defaults; See Section 6 for Long-Form]`

1. Save clean Indonesian spoken script (*lisan baku-natural*, zero em-dashes) to `projects/season-<N>/<ep>/script.txt`.
2. **Primary VO (`gemini-3.8-flash-tts`, locked cast):**
   ```powershell
   python .agents/skills/hubz-story-skill/scripts/gemini_tts_gen.py `
     --script projects/season-<N>/<ep>/script.txt --out projects/season-<N>/<ep>/audio/narration_raw.mp3 `
     --pillar sejarah --preset hubz-id-male --chunk-lines 0 `
     --director-note "<emotional & pacing arc>"
   ```
   - **Verified `id-ID` Presets:** `hubz-id-male` (`id-id-assistant-1`), `hubz-id-male-young` (`id-id-podcaster-1`), `hubz-id-female` (`id-id-storyteller-1`), `hubz-id-duet` (`Host`/`Aji`/`Pak Joko`=`id-id-assistant-1`, `Wanita`/`Cindy`/`Sari`/`Ibu`=`id-id-storyteller-1`), and **`hubz-id-cast`** (`Host`/`Pak Joko`/`Petugas`=`id-id-assistant-1`, `Aji`/`Pria2`=`id-id-podcaster-1`, `Wanita`/`Cindy`/`Sari`=`id-id-storyteller-1`, `Ibu`=`id-id-tutor-1`).
   - **Expressive Intonation & Per-Role `--director-note` Rule (`S2-11` benchmark):** Never leave `--director-note` as a generic mood tag. Specify clear character contrast and act-by-act emotional arc (for example: energetic, cocky-at-first, defensive in debate, then humble for `Aji` on `id-id-podcaster-1`; calm dry deadpan wit for `Pak Joko` on `id-id-assistant-1`; solemn dramatic gravity on historical flashbacks; warming up on the callback outro). Inside `hubz-id-cast`, `gemini_tts_gen.py` automatically boosts `id-id-podcaster-1` with lively Jakarta conversational banter and natural pitch shifts.
   - **Speaker Tags & `talkRanges` Continuity:** `gemini_tts_gen.py`, `align_vo.py`, and `asr_check.py` strip speaker prefixes automatically so Gemini never reads `Aji:`/`Pak Joko:` aloud. Never split one dialogue line across shots with different `action` props (which resets `dt` mid-sentence), and pass `talkRanges` to `HubzCharacter3D` so intra-sentence pauses stay smooth.
   - **Tempo & API Guard:** Tune tempo with `speech_metadata.style`, `<short pause>`/`<long pause>`, `--pause-after`, or `--atempo` (`0.88-1.15`). Never pass `previous_interaction_id` on `gemini-3.8-flash-tts`.
   - **HARD BAN ON MULTI-MOOD CHUNK SCRIPTS FOR SHORTS (`190-290` words):** NEVER split a Short into `4-8` custom `gen_vo_dynamic.py` calls with changing per-beat `style` strings (timbre drifts at every seam). Always use `--chunk-lines 0` without `--pause-after` so Gemini 3.8 acts inside ONE locked voiceprint, then let `align_vo.py` shape breaths and the `1.05s` Act 3 Hush Silence.
3. **Whisper `large-v3-turbo` Alignment & Waveform-Aware Trim (`scripts/align_vo.py`):**
   ```powershell
   python .agents/skills/hubz-story-skill/scripts/align_vo.py `
     --ep-dir projects/season-<N>/<ep> --hook-line 2 --question-lines 4,13 --hush-line 9 --target-wpm 133
   ```
   - Pads `0.6s` silence on both sides (`language="id"`, `word_timestamps=True`), aligns back to `script.txt` via `difflib.SequenceMatcher`, scans onset and offset RMS energy, enforces `130-136 WPM` (`0.32s`/`0.48s`/`0.70s`/`1.05s`) with `12-18ms` micro-fades, and writes `audio/narration.mp3`, `remotion/src/word_pop.json`, `remotion/src/beats.json`, and `out/subtitles_id.srt`.
   - **Previs 3.7 Visual-Cost Manifest (`scripts/visual_cost_manifest.py`):** Once `beats.json` exists, author `remotion/src/visual_plan.json` (`--write-skeleton` seeds it; fields: `mode: 3d|2.5d|card|stock`, `stage`, `assets`, `fx`, `new_assets`) and run `visual_cost_manifest.py --ep-dir projects/season-<N>/<ep>`. Note: the `35%` high-workload warning is strictly for planning new-asset build effort and stage reuse; NEVER lower 3D lighting, shaders, or Full Cinema Quality to suppress this warning (`STYLE.md` Quality-First Visual Budget always wins).
4. **ASR Verification Gate (`--min-ratio 0.82`) & 30fps Lip-Sync Extraction (`extract_lipsync.py`):**
   ```powershell
   python .agents/skills/hubz-story-skill/scripts/asr_check.py `
     --script projects/season-<N>/<ep>/script.txt --word-pop projects/season-<N>/<ep>/remotion/src/word_pop.json `
     --audio projects/season-<N>/<ep>/audio/narration.mp3 --whisper-model large-v3-turbo --min-ratio 0.82
   python .agents/skills/hubz-story-skill/scripts/extract_lipsync.py `
     --ep-dir projects/season-<N>/<ep> --print-lines 2,6,8
   ```
   Confirm `ASR_CHECK_PASS` and `LIP_SYNC_OK`. Always pass `--whisper-model large-v3-turbo` for expressive multi-cast Indonesian VO or scripts with historical/foreign names (the default `base` model mishears expressive casual banter and foreign names like `Wu Sangui`/`Shanhai`). `extract_lipsync.py` emits `remotion/src/lip_sync.json` (`[openLevel 0..3, shape 0..3, energy 0..100]` at 30fps using real narration RMS + Indonesian vowel shapes `A/E`, `O/U`, `I`, and bilabial closure `M/B/P`) and prints exact word timestamps for direct-dialogue `talkRanges`.
5. **Real-Instrument 48 kHz Score & Micro-SFX (`scripts/audio_engine/`):**
   - Cached CC0 packs (`vsco2ce` + `vcsl` + `freepats`) load from `scripts/audio_engine/instruments/`. Always verify every instrument key against `instruments/index.json` verbatim before authoring the Music Cue Map (e.g., use `guitar_nylon` for sampled acoustic guitar, `frame_drum` variant `'large'`, `timpani`, `cellos`, `contrabass`, `violins`, `harp`). Optional physical/modal pluck synth (`scripts/audio_engine/pluck.py`, MIT port of `lemo-opuscar/core/audio/pluck.py`): `pluck('kalimba'|'music_box'|'nylon_guitar'|'harp', pitch, dur, vel)` and `strum(...)` for delicate data-reveal & transition notes.
   - Available `sfx.py` helpers (`SR = 48000`): `t_(d)`, `env(n_or_d, fade_in, fade_out)`, `env_exp(d, tau)`, `bp/lp/hp`, `noise(d)`, `brown(d)`, `norm(x)`, `click`, `clack`, `crash`, `whoosh(d, v)`, `creak`, `thump`, `step`, `ding(f)`, `pop`, `rumble`, `ignite`, `roar`, `heartbeat`, `marker_stroke(d, squeak, v)`, `magnet_clack(pitch, v)`, `stamp_thud(v)`, `turret_click(v)`, `add(buf, x, at, gain, pan)`.
   - **Realistic Foley, Ambience & Custom SFX (`earshot`, optional `48 kHz` WAV):**
     - Division of labor: keep `scripts/audio_engine/` for CC0 real-instrument musical beds (`music.wav`) and fast synthetic UI/whiteboard/chart micro-SFX (`whoosh`, `marker_stroke`, `magnet_clack`, `stamp_thud`, `turret_click`); use `earshot` (`.venv/Scripts/earshot.exe`) for realistic diegetic foley, physical impacts, historical/nature ambience beds, and multi-part custom SFX.
     - Search catalogue without loading ML models: `earshot sounds --search "<query>"`.
     - Render single `48 kHz` WAV (`--dur`, `--events`, `--bright`, `--size`, `--space`, `--lufs` as needed): `earshot make "<plain English foley prompt>" -o projects/season-<N>/<ep>/audio/sfx/<name>.wav`.
     - Build compound SFX from layers (`--no-listen` for fast offline draft, or default CLAP tuning): `earshot build "<compound sound>" --part "<layer 1>" --part "<layer 2>" -o projects/season-<N>/<ep>/audio/sfx/<name>.wav`.
     - Direct mix wiring: reference `sfx/<name>.wav` inside `projects/season-<N>/<ep>/audio/sfx_events.json` (`[{"path": "sfx/<name>.wav", "atSeconds": 12.4, "gain": 0.45}]`) anchored to `word_pop.json` / `beats.json` timestamps, then mix through `scripts/addmusic.py --events audio/sfx_events.json`.
     - Warmth and CPU guard: tune `gain` (`0.25-0.65`) and `--bright -0.2` if a hit feels harsh over narration; avoid passing `--listen` on every minor SFX because cold CLAP load takes ~`40-70s` on CPU (reserve `--listen`, `describe`, and `match` for hero foley or final audit).
   - **Audio Warmth, Phone-Speaker Low-End & Anti-Shrill Guard:** Avoid sustained high notes (`> C4`) and sharp `sfx.ding(>450 Hz)` on serious/finale beats; keep finales in warm low/mid registers (`cellos`, `violas`, `contrabass`, octave-3 `harp`/`guitar_nylon`) with `sfx.lp(..., 3600)` roll-off. For phone speakers, avoid pad chords below MIDI `48` (`C3`), give bass 2nd/3rd harmonics, trim `20-120 Hz` (`~ -3 dB`), and run `addmusic.py --voice-pocket --low-end-guard`.
   - Write `music.wav` (`48 kHz` stereo `PCM_16` with `S.room(raw_mix, size=0.62, mix=0.22)`) and `sfx_events.json` (`10-14` synced foley hits).
   - **J-Cut / L-Cut Overlap (`min 2` per video, canonical `DIRECTOR.md`):** Lead or trail picture cuts by `0.4-0.8s` (next line's opening words over outgoing shot for J-cut, or outgoing foley/music tail over next shot for L-cut) strictly on a `beats.json` boundary, never mid-word.

---

## 3. Phase 2: Guarded Assets, AI Depth Maps & 2D-CC Slicing `[Shared Assets; Depth Maps Shorts 9:16 Only]`

1. **Verify `gflow` credit balance first (`gflow credits user`), then generate painted worlds & character sheets (`gflow_batch_gen.py`):**
   ```powershell
   python .agents/skills/hubz-story-skill/scripts/gflow_batch_gen.py --manifest projects/season-<N>/<ep>/art_raw/manifest.json
   ```
   - Automatically checks Flow credit balance before generation, right after the first newly created image, and at completion (`CREDIT_CHARGE_ABORT` exit `2` if any credit is deducted).
   - **Per-Character Ref Cropping & Anti-Layout-Leak Rule (Adopted from `explainer3d-reel`):** Whenever using `--ref` image conditioning (`gflow_batch_gen.py` or `cf_flux2_gen.py`), **NEVER pass a multi-character cast sheet as the reference** (the generator copies the whole sheet layout, leaking uninvited characters and duplicate props into every shot). Instead, crop 1 clean reference per character/prop, explicitly state who is absent (*"hanya X yang muncul tepat satu kali; tidak ada Y di atas tanah"*), and always write *"Make a NEW shot with its own camera angle"* (never edit-style phrasing like *"change the box to..."*).
   - **Autonomous Visual QC Regeneration Policy (Zero-Credit):** Immediately inspect every generated asset via `read_file`. If anatomy, Stickman consistency, facial expression (no flat smiles), brightness/palette fit, composition clutter, gibberish text, or `160x90 px` Palm Test fails Hubz quality standards, silently refine the prompt and regenerate via `gflow-cli` WITHOUT asking user confirmation (internal cap: max `4` iterations per asset) before presenting verified winners.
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
4. **2D-CC Sprite Slicing & QA Check 1:**
   ```powershell
   python .agents/skills/hubz-story-skill/scripts/slice_and_key_sprites.py --config projects/season-<N>/<ep>/art_raw/slice_config.json
   ```
   - Visually inspect BOTH `inspect/*_props_sheet.png` and `inspect/*_anim_sheets.png` before coding scenes.

---

## 4. Phase 3: Remotion `HubzV6Engine.tsx` & Calibration `[Shorts 9:16 Only; See Section 6 for Long-Form]`

Copy `assets/HubzV6Engine.tsx` from **this skill folder** into `projects/season-<N>/<ep>/remotion/src/`:

- **Preload Rule:** Call `useSpriteTextures(TEXTURE_NAMES)` **outside** `<ThreeCanvas>` and gate `{allLoaded && <ThreeCanvas>}`.
- **Deterministic Rendering Mandate:** Zero `Math.random()`, `Date.now()`, or mutable frame state.
- **Core v6 Hybrid Components & Prop Signatures:**
  - **100% Real 3D PBR Stages (Recommended Default for All Season 2 Shots):**
    - Combine `assets/Hubz3DWorlds.tsx` (`<WorldAtmosphere3D preset="..." />` + `useProceduralPBRTextures(...)` + bespoke `<Ep>World3DStages.tsx` + `<LemoPostFX3D enableAO aoSamples={8..12} />`) with `<PaperCutSprite3D />` or `<HubzCharacter3D />` (`<LivingMultiplaneWorld25D />` fallback for legacy 2.5D).
    - Keep `enableDof={false}` by default (at `aperture 16` over `5-8` unit stage depths DoF is a measured no-op; enable only after lowering aperture to `f/2.8-4` and verifying a still).
    - `LemoDofAOScenePass` splits 3 passes (opaque 3D world -> GTAO multiply on opaque ONLY -> depth-tested composite of transparent `PaperCutSprite3D`/scrolls/particles -> optional Spiral DoF + Bloom + OutputPass) for zero AO halos.
  - **2D Fallback Backdrop:** `<PanoramicBackdrop3D radius={18} height={22.0} y={2.6} />` + `<MatchedGround3D opacity={0.22..0.30} />` + `<DepthLayer3D />`.
  - **Y-Billboard 2D Character for 3D Shots:** `<BillboardSprite3D texture aspect height position camPos flipX? scaleY? emissiveBoost? castShadow? />` (always faces `camPos` deterministically around Y).
  - **Standard 2D Plane Actors:** `<AnimatedWalkActor3D />` (`calcStrideSpeed()` + `walkXAt()`), `<AnimatedActingActor3D />` (`poseChangedAtSec`, `voAmp`), `<PropOrSilhouette3D />`.
  - **Environmental Motion & Atmospheric FX (30 fps):** `<CameraRig3D pos lookAt fov? shakeAmp? rollDeg? driftAmp? />`, `<WindSwayMesh3D />`, `<LivingFlame3D baseLock={0.68..0.76} />`, `<AnimatedFXSprite3D />`, `<SunbeamsFX color? opacity? />`, `<WindDustFX />`, `<RollingMist3D />`, `<SmoothRain3D />`, `<LivingSmoke3D />`, `<DriftingLeaves3D />`, `<SoftMercyMotes3D />`, `<ForegroundParallax3D />`. Procedural FX trails (meteor/comet streaks) use one neutral white-alpha ramp texture tinted per shot via the material `color`, never a baked tint per shot.
  - **Post-Processing & Transitions:**
    - `<CinemaPostFX3D focus? aperture? maxCoc? bloomStrength? bloomThreshold? bloomRadius? enableDof? />` (lightweight 2.5D default), `<SceneTransitionOverlay cues={SceneTransitionCue[]} />`, and `<CinemaFinishOverlay />`.
    - **`assets/Hubz3DWorlds.tsx` (`<WorldAtmosphere3D />`):** Presets `desert-monument`, `volcanic-ash`, `deep-monochrome`, `abyss-ocean`, `cosmic-void`, `clean-editorial`, `night-hill` include `PMREM` IBL + Sky Backlight Dome + `FogExp2` + `2048px` 3-point rig + mist. **Gate every episode-local `directionalLight`, `pointLight`, and `RoomHemisphereBounce` behind `look === "base"`**; when active, dim motivated practicals to `~2.5-4` (not `9`) so doubled diffuse never blows past `bloomThreshold 1.02`.
    - **`<LemoPostFX3D />` (`lemo-opuscar/core/three/post.js`):** `MSAA 4x HalfFloat` + 3-pass `GTAOPass` + anti-bleed spiral DoF + `ssaa?: 1|1.5|2` + `UnrealBloomPass` + linear grade/`fade` + `OutputPass` + post-tonemap sRGB grain + GPU pass disposal, alongside `useProceduralPBRTextures`, `<Stickman3D />`, `<SteppedMasonryPyramid3D />`, `<PaperCutSprite3D />`, and `<SepiaArchivalGradeOverlay />`.
  - **Season 2 & Long-Form Reusable Lemo-Class Visual Modules (`assets/`):**
    - **`assets/HubzWhiteboardCard.tsx` (Long-Form 16:9 Editorial Kinetic Cutaway Plate, Non-Slide):**
      - Lightweight pure-2D DOM/SVG cream (`#FAF6EE`) or `frosted` (`rgba(14, 17, 23, 0.84)`) cutaway plate with episode themes (`amber`, `navy`, `teal`, `crimson`, `emerald`, `slate`), compact kicker badge, frame-0 visibility, and 4 kinetic layouts (`visual` Ken Burns `gflow` art + corner stat/stamp, progressive `timeline`, single-stat `callout`, and `custom` animated SVG). Hard ban on PowerPoint bullet slides (`split`/`items`).
      - Tactile details: subtle corner registration marks (`!frosted`), `<WhiteboardStrokePath d stroke? strokeWidth? delayFrames? durationFrames? dashed? />` animated SVG stroke-dashoffset connectors/underlines, diagonal gloss (`showSheen`), and spring-recoil verdict `stamp`.
      - Keep holds to `4-7s` max (`<= 10-15%` of total runtime), reserve `bottomSafePx >= 110` above calm `Opsi A` subtitles, show bottom-right primary-source citation, assert `checkWhiteboardReadTime(texts, durationSec)` (`max(1.8s, chars/15 + 1.5s)`), pair reveals with `earshot` / `sfx.marker_stroke` / `magnet_clack` / `stamp_thud`, and unmount `<ThreeCanvas>` during these full-frame 2D beats (`40-60 fps`).
    - **`assets/HubzOpuscar3DFX.tsx` (Opuscar-Adopted 3D Cinema & Shader Suite):**
      - 8 shader helpers: `createXRayThicknessMaterial()` + `HubzXRayColorizerShader` (volumetric dual-energy X-ray), `createCutawayDyeMaterial()` (world-space 45-degree cutaway hatching + spherical `dye-by-system` focus), `createWhiteModelProjMaterial()`, `<HubzDataStack3D />` (`InstancedMesh` unit stacks), `createCelGradientMap()`, `warmUmberShade()`, `createBlueprintMorphMaterial()` (`#11 Titanic`), and `createUnderwaterCausticsMaterial()` (`#14 Shape of Water`).
      - 3 Full Cinema Quality 3D stages: `<BlueprintTo3DReveal />` (white `THREE.EdgesGeometry` + dashed `GreaterDepth` pass + `#12306B` shell morphing to PBR), `<UnderwaterStage3D />` (`#041414` teal fog, Snell-window ceiling, 5 light shafts, 380 instanced bubbles, gold practical orb), and `<CinemaFireball3D />` (turbulent fBM plasma dome + toroid + shockwave + 1,800 embers + dynamic rim lighting).
    - **`assets/HubzEnvironmentKit3D.tsx` (Opuscar98 Full-Cinema 3-Depth Exterior Kit):** Drop-in wide-world modules `AtmosphericHorizon3D` (Rayleigh/Mie/cirrus sky dome GLSL shader, `<fog>`, dual distant 360-degree silhouette rings, low-sun + cool 1/4 fill lights), `CityBlockBackdrop3D` (*West Side Story* & *Rocky* brick/asphalt PBR blocks, iron fire escapes & stairs, awnings, water towers, streetlamps, catenary wires, distant skyline), `AlpineMeadowForest3D` (*Sound of Music* `96x96` rolling terrain, `4,800+` GLSL wind-animated grass blades, `650+` flowers, `136+` multi-tier forest trees, drifting 3D cloud clusters), and `SunlitWaterShader3D` (*Rocky* `140x140` multi-wave water shader with Schlick Fresnel & golden `5-10 deg` sun glitter), plus `computeOrbitCamera` & `CAMERA_SCALE_PRESETS` enforcing Wide/Aerial, Low-Angle Hero, and Rising Orbit variety.
    - **`assets/HubzRoomAmbience3D.tsx` (5-Layer 3D Room Ambience & Pacing Pack):** `<RoomHemisphereBounce />`, `<WindowSunbeams3D />`, `<FloorContactBlob3D />`, `<LampLightPool3D />`, `useWindowBackdropTexture()`, `<AmbientDustMotes3D />`/`<SteamWisps3D />`, `<AmbienceGradeOverlay mood="day"|"afternoon"|"night"|"boardroom"|"studio" />`, `CAMERA_MOVES_8`, `calcShotPunchIn()`, and `<WhipTransitionOverlay />` paired with `sfx.whoosh()`.
    - **Local Zero-Credit CC0 Props, OFL/Apache Fonts & Story Seeds:** Reuse verified CC0 Poly Haven `.glb` models & 2K PBR textures (`lemo-opuscar/core/assets/polyhaven/`), OFL/Apache fonts (`Fredoka`, `Lilita One`, `IM Fell English`), and local font/prompt libraries when present in workspace.
    - **`$0` Cutaway Reel Builder (`scripts/hubz_cutaway_reel.py`):** Self-contained zero-API-cost cutaway reel builder turning `gflow-cli` (`0`-credit) cutaway stills + `gemini-3.8-flash-tts` VO + Whisper `word_pop.json` into `1080x1920 @ 30fps` reels with 8-move choreography, `>3.8s` punch-ins, 3-frame motion-blur whips, `sfx.whoosh()` + acoustic bed, semantic captions, and `master_mux.py` (`-14.0 LUFS`).
    - **`assets/HubzDataSketch.tsx` (V2 Living One-Take Engine):** Reusable `16:9` & `9:16` hand-drawn chart (`2.35x` close-up open -> live pencil tracking + frozen Y-axis -> creeping Dutch roll -> 2-frame punch-in + shake + red torn ceiling scar + `blue -> red` pencil flip -> 4-click rescale -> full pull-out -> `morph-stripes` sweep; paired with `scripts/audio_engine/dataviz_sonify.py` `render_dataviz_stem(..., axis_grow_sec, morph_sec)`).
    - **`assets/HubzArchiveLoupe.tsx`:** Backlit light-table (`#F7F9FB`) upgrade for `ProofClipCard` with animated `2.6x` optical loupe, landing shadow, highlight band, and catalogue plate (for sharp document/webpage proofs only).
    - **`assets/HubzEvidenceDesk.tsx`:** Dark forensic board (`#0B0C0E`, `#FF4A2E` signal accent) with clock readout, greyscale source framing, `multiply` highlight, and `✓` / `TERBANTAH` / `≈ BELUM TERBUKTI` stamps.
    - **`assets/HubzCrowdSim.tsx`:** Warm lab-board 50-100 agent simulation (`pip-simulation` craft) for Indonesian population/survey stats.
    - **`assets/HubzCharacter3D.tsx` (Full-3D Bezier Stickman Rig):**
      - Continuous `QuadraticBezierCurve3` + `TubeGeometry` pure-black limbs, dynamic shoulder-girdle lift (`lShDyn`/`rShDyn`), `dt = sec - shotStart` acting envelopes, hip/head sway, `reaction_nod`, squash-stretch, inverted-hull outlines, UV-aligned head (`SphereGeometry` `rotY = -Math.PI/2`) & torso (`CapsuleGeometry` `rotY = Math.PI`).
      - 30fps `lip_sync.json` gated by `talkRanges` (`< 0.42s` pause floor `0.52`). Keep `InstancedMesh` props with `frustumCulled={false}` + `useLayoutEffect`. Canonical `sitDrop = -0.32` (up to `-0.53` on logs/boulders; re-check head/neck prop offsets per shot).
    - **`assets/HubzCaptionID.tsx` (Indonesian Semantic Subtitles & Numeral Normalizer):** Two modes sharing `normalizeIndonesianNumbers()`: (1) **Shorts `9:16`** `buildIndonesianSemanticChunks(WORD_POP)` + `<HubzCaptionID />` (`2-4` word `#FFD426` karaoke pop); (2) **Long-Form `16:9`** `buildIndonesianLongformChunks(WORD_POP)` + `<HubzCaptionLongformID />` (Opsi A calm `6-10` word / `<= 64` char natural clauses, zero per-word karaoke jump, compact non-narrator speaker badge, `bottomPx={24}`).
    - **`assets/HubzMapDive3D.tsx`:** Reusable R3F 3D `128x128` ridged-multifractal terrain relief (`map-explainer` craft) with aligned PBR satellite/topographic maps (baked low-sun shadows + Sobel normal + land/sea roughness, plus optional external `albedoTexture`/`normalTexture`), zero-penetration draped twin-lane glowing amber routes (`160` surface-hugged steps), and optional clean coordinate `pins`.
    - **Local Zero-Credit CC0 Props & OFL Fonts (`lemo-opuscar/core/`):** When the workspace includes `lemo-opuscar/`, reuse its verified CC0 Poly Haven 3D models & 2K PBR textures (`lemo-opuscar/core/assets/polyhaven/`, e.g. `desk_lamp_arm_01`, `tea_set_01`, `walnut` wood textures) and local OFL fonts (`lemo-opuscar/core/fonts/`: `Fredoka`, `Lilita One`, `IM Fell English`) instead of downloading from scratch.
  - **Fast Deterministic Patch-Splice Renders:** Because Remotion frames are deterministic (`sec = frame / fps`), after targeted framing/subtitle fixes you can re-render ONLY the changed hard-cut frame ranges (`--frames=A-B --muted`), splice segments via FFmpeg `trim=start_frame:end_frame` + `concat`, verify exact `totalFrames` with `ffprobe`, and re-master with `master_mux.py` (cutting iteration time from 10+ minutes to ~2-3 minutes).
  - **LemoPostFX3D Pass 3 Background Guard:** `Hubz3DWorlds.tsx` nulls `this.scene.background` inside Pass 3 (`try/finally`) so Three.js `WebGLRenderer.render()` never wipes Pass 1 opaque color during transparent overlay compositing.
  - **Season 2 Source Card & Legacy Captions:**
    - `<SourceCard pillar="sejarah"|"sains" source detail startSec endSec note? topPx? />`, `<BrandWatermarkOverlay />` (do NOT render inside video).
    - `<SmartKaraokeCaption words={WORD_POP} accentWords={ACCENT_WORDS} maxWords={3} maxChars={24} bottomPx={410} />`: legacy 3-word karaoke phrase caption (`bottomPx={400..420}` above `380px` Shorts/Reels/TikTok UI danger zone verified via `contact_sheet.py --grid shorts`, auto-fit `54px/48px/44px`, `#FFD700` highlight & `#1A1A2E` outline; legacy 1-word `<WordPopCaption />` fallback).
- **Animation Clocks, Stride Calibration & UI Motion:**
  - Keep character sprites on **twos (`12 fps`)**, camera/parallax/shaders/particles on **ones (`30 fps`)**.
  - Walk/run cadence: `9-10 fps` solemn, `12 fps` standard walk (`strideRatio ~0.65`), `14-16 fps` urgent jog (`strideRatio ~1.05`). Feet slide backward -> raise `vx` or lower `cycleFps`; feet ski forward -> lower `vx`.
  - UI/card motion: use `spring()` or eased bezier with clamp (linear strictly for continuous pans); combine opacity + translateY + scale over `15-20` frames entrance and `8-10` frames exit.
- **Strict `sprite_dims.json` Aspect Lookup (Anti-Squish Guard):** `slice_and_key_sprites.py` saves cycle aspect ratios under the cycle prefix key (e.g., `DIMS["host_v2"]`, NOT `DIMS["host_v2_0"]`). NEVER use silent fallback constants like `?? 0.62` that silently stretch heads; assert/require the exact `sprite_dims.json` key so Stickman heads always stay 100% circular.
- **100% All-Shot `9:16` Per-Frame Asset-Leak Check & No-Full-Render-First Gate (QA Check 2 + Gate 1.5):**
  1. Run static 3D hygiene + manifest checks: `python .agents/skills/hubz-story-skill/scripts/qc_pixel_scan.py --audit-3d projects/season-<N>/<ep>/remotion/src` and `visual_cost_manifest.py --ep-dir projects/season-<N>/<ep>`. **NEVER run full `npx remotion render` upfront.**
  2. Run the mandatory 1-command batch still calibration (`python .agents/skills/hubz-story-skill/scripts/calibrate_stills.py --ep-dir projects/season-<N>/<ep> --keep-stills`), which renders the midpoint still of **100% of VO lines and distinct shots in `beats.json`** into `out/calib_sheet*.png` + full-size PNGs in `out/calib_stills/`.
  3. Inspect **EVERY** rendered frame via `read_file` specifically for **asset leaks** (out-of-era costumes/props, stray meshes, broken normals/inverted geometry, lighting/exposure leaks, floating props/air gaps, wrong VO-prop sync) alongside the 4 high-risk 3D zones: (a) closest character-to-wall/floor shot (`0` leg sinking), (b) closest 2-character shot (`pak-joko` brim `dx >= 1.0` & `pat-shoulder` height), (c) wide monument shot (`0` stacked overhang), and (d) every science cutaway (`flush` strata contact, bedrock base, `9:16` margins).
  4. Enforce the **5-Point Visual Defect Hard-Reject Check**: (1) zero sinking/clipping/edge-crop; (2) zero primitive-box heroes or stacked overhang; (3) literal context-grounded science dioramas; (4) zero recycled static hero shots across distinct events; (5) zero giant center plaques. Patch any defect and re-render only affected stills until clean.
  5. **STOP AT GATE 1.5:** Present the clean per-frame sheets (`calib_sheet*.png` / `precheck_part*.png`) and brief inspection summary to the user, and wait for explicit go-ahead (e.g., `"render penuh"` / `"approve"`) before running full `npx remotion render` and `master_mux.py` (unless explicitly waived upfront).
- **Windows PowerShell Remotion `--props` Rule:** When passing JSON props to `npx.cmd remotion still` (e.g., `hideCaptions: true` for clean thumbnails), Windows PowerShell 5.1 strips inner quotes from inline `--props='{"hideCaptions":true}'`. Always write a temp file (`Set-Content -Path 'props_hide.json' -Value '{"hideCaptions":true}' -Encoding ascii`), pass `--props="props_hide.json"`, and delete the temp file after rendering.
- **Three.js / R3F Performance, Toon & `.glb` Asset Hygiene (Adopted from `threejs-*` r186 Skills):**
  - **Compress Every CC0 `.glb` Before Import:** Run `npx @gltf-transform/cli optimize model.glb model.opt.glb --compress draco --texture-compress webp --texture-size 1024` (always run `optimize`/`draco` LAST; use `npx gltfjsx model.glb --transform --types` for editable TSX room props; import loaders from `three/addons/...`, never deprecated `three/examples/jsm/...`).
  - **Zero Shader-Recompile Stalls Across Shots:** Never mount/unmount lights or toggle `castShadow` between shots (forces Three.js to recompile every lit material's shader); keep one fixed light rig and switch lights via `intensity={0}`.
  - **Fast Shadows Without Acne:** Use `shadows="percentage"` (`THREE.PCFShadowMap`, NOT deprecated `PCFSoftShadowMap`), set `shadow.normalBias = 0.02` & `shadow.bias = -0.0001` with tight shadow-camera bounds, freeze static scenery shadows (`light.shadow.autoUpdate = false; light.shadow.needsUpdate = true`), and prefer cheap radial-gradient floor contact blobs (`y = 0.001`, `depthWrite: false`) or baked `<ContactShadows frames={1} />` on non-hero furniture.
  - **Cut Draw Calls & Avoid Hidden Double-Passes:** Use `InstancedMesh` / drei `<Instances>` for repeated rain streaks, trees, tiles, or houses, `BufferGeometryUtils.mergeGeometries` for static scenery sharing a material, and `matrixAutoUpdate = false` on static meshes. Avoid `MeshPhysicalMaterial` `transmission > 0` (re-renders the entire opaque scene a second time every frame) and set `forceSinglePass: true` on `transparent` + `DoubleSide` meshes.
  - **Crisp Cel-Shaded Toon Recipe (`MeshToonMaterial`):** Build a 3-step `DataTexture(new Uint8Array([110, 195, 255]), 3, 1, THREE.RedFormat)` with `NearestFilter` (keep default linear color space for scalar maps; set `THREE.SRGBColorSpace` ONLY on color maps / `CanvasTexture` albedo).
  - **Leak-Free Disposal on 25,000-Frame Renders:** `material.dispose()` does NOT dispose its textures and R3F never auto-disposes `<primitive object={...} />`; always dispose procedural `CanvasTexture`s/geometries in `useEffect` cleanup and reuse module-level `Vector3`/`Matrix4` scratch objects outside per-frame loops.

---

## 5. Phase 4: Audio Mix, Broadcast Mastering (`master_mux.py`) & QA Checks 3-4 `[Shared Shorts & Long-Form]`

1. Mix VO + optional `music.wav` + `sfx_events.json` strictly via `scripts/addmusic.py` (which enforces `asplit=2[voice][control]` before `sidechaincompress`; NEVER hand-write ad-hoc FFmpeg `sidechaincompress` filtergraphs without `asplit`):
   ```powershell
   python .agents/skills/hubz-story-skill/scripts/addmusic.py `
     --speech projects/season-<N>/<ep>/audio/narration.mp3 `
     -m projects/season-<N>/<ep>/audio/music.wav --music-volume 0.24 `
     --duck --duck-ratio 2.5 --duck-attack 40 --duck-release 650 `
     --voice-pocket --low-end-guard `
     --beats projects/season-<N>/<ep>/remotion/src/beats.json `
     --events projects/season-<N>/<ep>/audio/sfx_events.json `
     -o projects/season-<N>/<ep>/audio/final_mix.wav
   ```
   (Or pass `-i <video.mp4>` to output a mixed MP4 directly, and omit `-m` altogether for pure-ambience/horror episodes with zero music bed.) `--voice-pocket` carves `-3.5 dB` around `1.4 kHz` (`300 Hz - 4 kHz`) on the music bed so narration cuts through cleanly, and `--low-end-guard` trims muddy sub-bass (`36 Hz` HPF + `-2.5 dB @ 95 Hz`) for phone speakers. Immediately run `python .agents/skills/hubz-story-skill/scripts/prerender_audit.py --ep-dir projects/season-<N>/<ep>` after mixing to verify `vo_env_corr >= 0.45` (and `music_env_corr <= 0.70` when `music.wav` exists) before running `master_mux.py`.
2. **Shared Indonesian Story, History & Long-Form SFX Bank (`assets/sfx/` + `addmusic.py` Events):**
   - Check `assets/sfx/catalog.json` first (56 curated `48 kHz` WAVs built offline via `scripts/build_sfx_bank.py` across `beds/`, `horror/`, `daily/`, `street/`, `doc_lf/`, `history_s2/`, and `transitions/`). Run `earshot make` only when an episode needs custom one-off foley not already in `catalog.json`.
   - Each entry in `audio/sfx_events.json` supports `path` (relative to `sfx_events.json` or workspace root), timing via `atSeconds` OR `lineId` + `anchor` (`"start"` | `"end"`) + `offsetSec` (resolved automatically from `--beats beats.json`), plus optional `gain` (`0-4`), `loop` (`true` requires `duration`), `duration`, `fadeIn`, `fadeOut`, `pan` (`-1.0` left to `1.0` right), `lowpassHz` (`80-20000`, ideal for distant behind-wall knocks at `650-800 Hz`), and `highpassHz` (`20-12000`). Example pattern for horror: loop `assets/sfx/beds/kos_fridge_neon_hum.wav` with `duration` stopping `0.2s` before `--hush-line`, and drop total silence (`0` bed, `0` BGM) before the final close-mic knock (`pan: 0.75`).
3. **Broadcast Mastering (`master_mux.py`, MIT pattern from `lemo-opuscar/core/render/mux.sh`):**
   ```powershell
   python .agents/skills/hubz-story-skill/scripts/master_mux.py `
     --video projects/season-<N>/<ep>/out/raw.mp4 `
     --audio projects/season-<N>/<ep>/audio/final_mix.wav `
     --out projects/season-<N>/<ep>/out/<ep>-v6-final.mp4 --fps 30
   ```
   - Runs two-pass linear `loudnorm` (`-14.0 LUFS` / `TP -1.2`) + `192 kHz` 4× oversampled `alimiter` with **`latency=1`** (compensates 10 ms look-ahead so SFX stay frame-exact) + automatic up-to-3× AAC true-peak guard (`<= -1.0 dBFS`) + WAV header truncation check.
4. **Burned-In Subtitle `.srt` Naming:** Because captions are burned into the video, name any exported subtitle file `subtitles_id.srt` (never identical to `<ep>-v6-final.mp4`) so desktop players do not render duplicate captions.
5. **Reading-Time & Mobile Text Floor:** Every on-screen evidence card, whiteboard card, or infographic text block must remain readable for at least `max(1.8, non_space_chars / 15 + 1.5)` seconds (verify via `checkWhiteboardReadTime()` in `HubzWhiteboardCard.tsx`), stay `>= 24px` (`>= 32px` for secondary labels at 1080p), and avoid 1-word orphan wrap lines on large headlines.
6. **QA Check 3 (Mandatory Pixel Leak + Render/Motion/Loudness QC):** Run BOTH:
   - `python .agents/skills/hubz-story-skill/scripts/qc_pixel_scan.py --video <mp4>` (pass `--ignore-sec` only for verified intentional full-black transitions) -> `QC_CHECK_PASS`.
   - `python .agents/skills/hubz-story-skill/scripts/qc.py --render <mp4> --max-still 3 --ignore-bottom-pct 28` (Shorts `9:16`) OR `--max-still 4 --ignore-bottom-pct 22` (Long-Form `16:9`) to check `-14.0 LUFS` / `<= -1.0 dBTP`, zero black gaps `>= 0.5s`, zero empty frame-0, and zero frozen camera stalls (`--ignore-bottom-pct` masks captions). Run `qc.py` read-only (never `--fix` or `--layout`); optionally run `scripts/sync_check.py` for SFX onsets (`<= 0.1s`). Optionally verify hero foley with `earshot describe <sfx.wav>` or `earshot match <sfx.wav> "<intended sound>"`, or render a visual audio-sync sheet via `earshot sheet <mp4> -o out/audio_sheet.png --detail low` and inspect with `read_file`.
7. **QA Check 4 (100% VO-to-Visual Sheet, Safe-Zone Sheet, 0.2s Action Strip & Transition Strip):**
   - **Mandatory 100% VO-Audit Sheets:** Run `python .agents/skills/hubz-story-skill/scripts/contact_sheet.py <mp4> --vo-audit --beats remotion/src/beats.json -o out/vo_audit.png` and inspect EVERY page (`_part1.png`, `_part2.png`, ...) via `read_file` verifying every prop, action, mood, and light direction matches the VO burned below each tile.
   - **Safe-Zone & Transition Sheets:** Run `contact_sheet.py <mp4> -o <out.png> --at "<16_to_20_timestamps>" --cols 4 --grid shorts` (or `--grid tiktok` / `--grid 16x9`), plus optional `--transitions --beats remotion/src/beats.json` (`3` frames/cut).
   - **Enlarged `0.2s` Action-Strip Audit:** For the 2 most complex physical actions (picking/placing props, pat-shoulder, eyebrow mood turns), sample `6-8` frames `0.2s` apart (`--cols 4`): verify clean hand contact, wheel/ball rotation (`distance / radius`), and accurate eyebrow angles.
   - **9-Point Sheet Checklist + 5-Point Visual Defect Gate:** (1) Frame `0` hooks immediately; (2) zero edge/safe-zone clipping or giant center plaques; (3) zero character sinking or `9:16` edge slices; (4) mobile-readable labels; (5) neighboring panels visibly progress; (6) clean transitions (no ghost text); (7) ending stays alive; (8) consecutive layout variety (`max 2` talking heads, literal cutaways); (9) consistent palette, PBR, fonts, and character scale.
   - **Fresh-Eyes Critic & Optional Motion Bench:** Build all episode scenes in one coherent agent pass, optionally spawn one fresh-eyes critic subagent to inspect the sheet + script for top 5 flaws, and optionally check motion % via `npx givemotion analyze <final.mp4> --motion [--compare <ref.mp4>]`.

---

## 6. Long-Form 16:9 Production Standard (`projects/longform/`) `[Long-Form 16:9 Only]`

Proven pipeline (`11-13` min, `1,350-1,650` words @ `122-134 WPM`, `1920x1080 @ 30 fps`) tuned for fast Intel iGPU / `16 GB RAM` renders while honoring the Quality-First Visual Budget. Do NOT run Shorts defaults (`--chunk-lines 0`, `align_vo.py --target-wpm 133`, `depth_map_gen.py`, `HubzV6Engine.tsx`) on Long-Form episodes:

- **Visual architecture (`~75-85%` Native 3D Living Worlds + `~10-15%` Opuscar DataSketch & Editorial Cutaways, `0` Lecture Boards):**
  - **Quality-First 3D Rooms & Full-Depth Exteriors (`~75-85%`):** Use `HubzCharacter3D.tsx` + reusable Indonesian 3D room sets (`kamar`, `dapur`, `kantor`, `jalan kompleks`, `RS`) + `HubzEnvironmentKit3D.tsx` (`AtmosphericHorizon3D`, `CityBlockBackdrop3D`, `AlpineMeadowForest3D`, `SunlitWaterShader3D`) with CC0 `.glb` props (`useGLTF`), `createXRayThicknessMaterial()`, and `createCutawayDyeMaterial()`. Strictly **BAN disguised 3D lecture boards** (`stackBoardTex`, `xrayBoardTex`, `useWallSignTexture` stat boards) and limit `point-map` teacher poses to **`<= 4` total** (`qc_pixel_scan.py --audit-3d` rejects violations). Keep Full Cinema Quality on Hooks (`0-30s`), Hero cutaways, exteriors, and Climax shots, enforcing the 4-Tier Camera Scale Variety Contract (`>= 2` Wide/Aerial, `>= 2` Low-Angle, `>= 1` Wide Orbit); gain `3-4x` laptop speed on routine rooms via `createCelGradientMap()`, `warmUmberShade()`, frozen static shadows, and zero shader recompiles.
  - **Opuscar Animated Graphs & Kinetic 2D Cutaways (`~10-15%`, `4-6s` max hold, `0` Static Bullet Slides):** Mandate **`<HubzDataSketch />` (`dataviz_sonify.py`)** (Opuscar hand-drawn pencil-tracking chart) for **ALL** numerical graphs, trends, and cost breakdowns. Hard ban on static `HubzWhiteboardCard` `split`/`items` walls. Optional `HubzWhiteboardCard kind="visual"` (paired with `gflow` editorial art) or `1-3` `<ProofClipCard />` captures (`4-6s` max hold; `0%` in `v2.2 Story` fiction/horror tracks) MUST unmount `<ThreeCanvas>` (`40-60 fps`), stay frame-0 visible, satisfy `checkWhiteboardReadTime()`, and pair with `HubzCaptionLongformID` (`Opsi A`).
- **Hard `3-5s` Camera Cut Rhythm (`max 5s` per framing):** Keep `0:00 - 0:30` high-energy (`32-35%` active motion, `5-7` visual cuts). Split any spoken line `> 6s` into `2-3` motivated camera cuts (`wide` -> `close-up expression` -> `prop insert`/`OTS`) so characters never freeze in long lecture poses, and never append a 60s silent bibliography outro.
- **Literal Sync, Still Calibration & Calm Subtitles:**
  - Verify 1:1 visual sync for every prop, time of day (`siang`, `sore`, `lembur malam`), location, and `sitDrop` offset (`-0.32` canonical, eye mask `y = 1.35`, neck pillow `y = 1.32`), plus frame-0 populated `<HubzDataSketch />` (`enableCamera={false}` or early `atSec`).
  - NEVER run a full `16:9` `npx remotion render` first: run `scripts/calibrate_stills.py --ep-dir projects/longform/<ep-slug> --keep-stills`, inspect every frame via `read_file` for asset leaks (out-of-era/stray assets, broken normals, lighting/exposure leaks), clipping, floating props, and VO sync across 100% of VO beats, room sets, 3D data props, and Opuscar cutaways, patch only affected stills until clean, then **STOP at Gate 1.5** for user go-ahead before running full `16:9` `npx remotion render`.
  - Subtitles: ALWAYS use **`buildIndonesianLongformChunks(WORD_POP)` + `<HubzCaptionLongformID />`** (`Opsi A` `6-10` word Indonesian clauses, numeral normalization `21-99`, zero karaoke pop, non-narrator speaker pill only, `bottomSafePx >= 110`).
- **Scene-adaptive Multi-Cast VO (`122-134 WPM`, `25-35%` Doc / `45-65%` `v2.2 Story` Dialogue):** Default to `--preset hubz-id-cast` (`Host`/`Pak Joko`/`Petugas`=`id-id-assistant-1`, `Aji`/`Pria2`=`id-id-podcaster-1`, `Wanita`/`Cindy`/`Sari`=`id-id-storyteller-1`, `Ibu`=`id-id-tutor-1`) so `Aji:` speaks directly alongside co-cast instead of silent 3rd-person reporting, using speaker-pure chapter chunks with per-chunk RMS matching, chunk-local Whisper alignment, and `extract_lipsync.py` for 30fps lip-sync. Inject `[cue]` tags into `script.txt` right before `gemini_tts_gen.py`.
- **Primary-source proofs & pre-TTS lint:** Capture webpage proofs via `scripts/capture_proofs.py --md <obsidian-lf.md> --out-dir projects/longform/<ep-slug>/remotion/public/proofs`, extract & validate `3-4` Mini-Mystery scripts via `scripts/extract_longform_script.py --min-words 1350 --max-words 1650` (enforcing `--min-dialogue-pct 22`, `--min-speakers 2`, and `--max-line-words 34`), and mirror to `Hubz/Ngonten/Script/Longform/<ep-slug>.md`.
- **Fast local Remotion render (`CPU / Intel iGPU, 16 GB RAM`):** Avoid CSS `filter: drop-shadow` on animated layers and `<svg><pattern>` grids. Unmount `<ThreeCanvas>` on 2D card beats, apply Section 4 Three.js hygiene (`gltf-transform` Draco+WebP `1024px`, fixed light rig, `InstancedMesh`, frozen static shadows, `MeshToonMaterial` gradientMap), render with cached `chrome-headless-shell.exe` (`--concurrency=8 --image-format=jpeg --jpeg-quality=90 --muted --gl=angle`), then mux with `master_mux.py` (`-14.0 LUFS`).

### Reusable Framing & Dialogue/Prop Timing Rules (Adopted from S2-12 Calibration)
- **Single-speaker close-ups:** Keep tight dialogue close-ups framed on the active speaker (`fov` ~`40-41` deg) and move secondary characters cleanly outside the frame rather than clipping a secondary head at the horizontal edge of a `9:16` viewport.
- **Word-synced actions & `propEventStart`:** Anchor physical prop/character reactions (`kick-stone`, `slip-balance`, `crouch-pick`, `crouch-put`, or thermal/ballast events) to the spoken cue timestamp in `word_pop.json` rather than raw shot start, and keep a single continuous speaker turn in one action (`dt`) so arms and torso never reset mid-sentence.
