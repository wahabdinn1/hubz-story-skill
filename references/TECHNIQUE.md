# Hubz Story (`v1.5.0`): Portable Engineering & Production Toolchain (`TECHNIQUE.md`)

Technical reference for Phases 1-4 (after Gate 1 approval). All bundled scripts resolve paths dynamically from `__file__`, current working directory, or environment variables (`HUBZ_WORKSPACE_ROOT`, `GFLOW_EXE`, `MUSE2API_URL`, `MUSE2API_KEY`) with **zero hardcoded user paths**.

---

## 1. Environment & Tooling Discovery

- **Python venv (self-contained):** Create `<workspace>/.venv` via `pip install -r .agents/skills/hubz-story-skill/requirements.txt` (preferred; `doctor.py` auto-detects `<workspace>/.venv`, then `hubz-story-skill/.venv`, and falls back to `<workspace>/claude-code-video-toolkit/.venv` if already present). Contains `numpy`, `scipy`, `soundfile`, `soxr`, `numba`, `whisper`, `PIL`, plus optional `torch`, `transformers`, `safetensors` for depth maps.
- **Environment Doctor & Setup (`scripts/doctor.py`):** Stdlib-only preflight checker and setup helper (`python .agents/skills/hubz-story-skill/scripts/doctor.py [--json | --init | --store-key <NAME> [--sync-last30days] | --install-instruments]`). Audits `python`, `node`, `ffmpeg`, `ffprobe`, `gflow`, `chrome`, `yt-dlp`, `uv`, Python packages, CC0 instruments, and masked `.env` API keys (never prints secret values).
- **Skill scripts (100% self-contained in `<workspace>/.agents/skills/hubz-story-skill/scripts/`):**
  - `_paths.py` · `doctor.py` · `extract_longform_script.py` · `extract_lipsync.py` · `capture_proofs.py` · `gemini_tts_gen.py` · `align_vo.py` · `asr_check.py` · `addmusic.py` · `master_mux.py` · `gflow_batch_gen.py` · `cf_flux2_gen.py` · `muse_media_gen.py` · `depth_map_gen.py` · `slice_and_key_sprites.py` · `qc.py` · `qc_pixel_scan.py` · `sync_check.py` · `contact_sheet.py` · `make_thumbnails.py` · `fb_caption_gen.py` · `yt_title_lint.py` · `yt_retention_audit.py` · `ig_caption_lint.py` · `tiktok_lint.py`
  - `audio_engine/` (`sampler.py`, `pluck.py`, `sfx.py`, `fetch_instruments.py`, `instruments/` CC0 sample packs).
- **Asset providers:**
  - Primary (`0` credits): `gflow-cli` (`Nano Banana 2.1`, hardcoded `--model nano2 -n 1` inside `gflow_batch_gen.py` with automatic credit-drop abort).
  - Optional free cloud backup (`10,000` Neurons/day): `scripts/cf_flux2_gen.py` using Cloudflare Workers AI `@cf/black-forest-labs/flux-2-klein-4b` (Apache-2.0, supports `t2i` and up to 4 `--ref` images via `CLOUDFLARE_ACCOUNT_ID` + `CLOUDFLARE_API_TOKEN`).
  - Optional secondary / `i2v` B-roll: local `muse2api` (`MUSE2API_URL` + `MUSE2API_KEY` in `.env`, default `http://127.0.0.1:18610`).
- **Windows UTF-8 Rule:** Write JSON/Markdown/TXT with Python `encoding="utf-8"` (never PowerShell 5.1 `Set-Content -Encoding UTF8` which inserts a UTF-8 BOM).

---

## 2. Phase 1: VO, Whisper Alignment, ASR Gate & Real-Instrument Audio (`48 kHz`) `[Shorts 9:16 Defaults; See Section 6 for Long-Form]`

1. Save clean Indonesian spoken script (*lisan baku-natural*, zero em-dashes) to `projects/season-<N>/<ep>/script.txt`.
2. **Primary VO (`gemini-3.8-flash-tts`, locked cast `#1` & `#5`):**
   ```powershell
   python .agents/skills/hubz-story-skill/scripts/gemini_tts_gen.py `
     --script projects/season-<N>/<ep>/script.txt --out projects/season-<N>/<ep>/audio/narration_raw.mp3 `
     --pillar sejarah --preset hubz-id-male --chunk-lines 0 `
     --director-note "<emotional & pacing arc>"
   ```
   *(Pass `--pillar sejarah`, `sains`, `islamic`, or `longform`. Presets: `hubz-id-male` (`id-id-assistant-1`, default for all-male/narrator Shorts), `hubz-id-female` (`id-id-storyteller-1`), and `hubz-id-duet` (auto-required whenever a female character like `Cindy` or `Sari` speaks direct dialogue in Shorts: prefix ONLY her spoken dialogue lines with `Cindy:`, `Sari:`, or `Wanita:`, cap at `2-4` female turns per Short with ONE unified `style`; `align_vo.py` and `asr_check.py` strip speaker prefixes automatically so subtitles stay clean). Tempo can be tuned via `speech_metadata.style`, inline `<short pause>` / `<long pause>` tags, `--pause-after`, or `--atempo` (`0.88-1.15`). Never pass `previous_interaction_id` on `gemini-3.8-flash-tts` (audio input modality is disabled). **HARD BAN ON MULTI-MOOD CHUNK SCRIPTS FOR SHORTS (`<= 300` words):** NEVER split a Short into 4-8 custom `gen_vo_dynamic.py` calls with changing per-beat `style` strings, because without cross-call audio memory, timbre/pitch/room-tone jumps at every seam. Always use `--chunk-lines 0` (without `--pause-after`) so `gemini-3.8-flash-tts` acts out whispers, character voices, and emotional shifts naturally inside ONE locked voiceprint from script cues (`"bisik..."`, `"teriak..."`, `"katanya pelan"`), then let `align_vo.py` shape exact breaths and Act 3 Hush Silence (`1.05s`) deterministically.)*
3. **Whisper `large-v3-turbo` Alignment & Waveform-Aware Trim (`scripts/align_vo.py`):**
   ```powershell
   python .agents/skills/hubz-story-skill/scripts/align_vo.py `
     --ep-dir projects/season-<N>/<ep> --hook-line 2 --question-lines 4,13 --hush-line 9 --target-wpm 133
   ```
   Pads `0.6s` silence on both sides before transcribing (`language="id"`, `word_timestamps=True`), maps back to `script.txt` via `difflib.SequenceMatcher`, scans actual audio RMS energy on **BOTH onset and offset**, tightens inter-line pauses/tempo to the Single Source of Truth (**`130-136 WPM`**, `0.32s`/`0.48s`/`0.70s`/`1.05s`), applies `12-18ms` micro-fades, and writes `audio/narration.mp3`, `remotion/src/word_pop.json`, `remotion/src/beats.json`, and `out/subtitles_id.srt`.
4. **ASR Verification Gate (`--min-ratio 0.82`) & 30fps Lip-Sync Extraction (`extract_lipsync.py`):**
   ```powershell
   python .agents/skills/hubz-story-skill/scripts/asr_check.py `
     --script projects/season-<N>/<ep>/script.txt --word-pop projects/season-<N>/<ep>/remotion/src/word_pop.json --min-ratio 0.82
   python .agents/skills/hubz-story-skill/scripts/extract_lipsync.py `
     --ep-dir projects/season-<N>/<ep> --print-lines 2,6,8
   ```
   Confirm `ASR_CHECK_PASS` and `LIP_SYNC_OK`. `extract_lipsync.py` emits `remotion/src/lip_sync.json` (`[openLevel 0..3, shape 0..3, energy 0..100]` at 30fps using real narration RMS + Indonesian vowel shapes `A/E`, `O/U`, `I`, and bilabial closure `M/B/P`) and prints exact word timestamps for direct-dialogue `talkRanges`.
5. **Real-Instrument 48 kHz Score & Micro-SFX (`scripts/audio_engine/`):**
   - Cached CC0 packs (`vsco2ce` + `vcsl` + `freepats`) load from `scripts/audio_engine/instruments/`. Always verify every instrument key against `instruments/index.json` verbatim before authoring the Music Cue Map (e.g., use `guitar_nylon` for sampled acoustic guitar, `frame_drum` variant `'large'`, `timpani`, `cellos`, `contrabass`, `violins`, `harp`). Optional physical/modal pluck synth (`scripts/audio_engine/pluck.py`, MIT port of `lemo-opuscar/core/audio/pluck.py`): `pluck('kalimba'|'music_box'|'nylon_guitar'|'harp', pitch, dur, vel)` and `strum(...)` for delicate data-reveal & transition notes.
   - Available `sfx.py` helpers (`SR = 48000`): `t_(d)`, `env(n_or_d, fade_in, fade_out)`, `env_exp(d, tau)`, `bp/lp/hp`, `noise(d)`, `brown(d)`, `norm(x)`, `click`, `clack`, `crash`, `whoosh(d, v)`, `creak`, `thump`, `step`, `ding(f)`, `pop`, `rumble`, `ignite`, `roar`, `heartbeat`, `add(buf, x, at, gain, pan)`.
   - **Audio Warmth & Anti-Shrill Guard:** Avoid sustained high-octave notes (`> C4`, e.g. `flute D5` / high `violins A4`) and sharp high-frequency `sfx.ding(>450 Hz)` on serious or finale beats; keep documentary finales in warm low/mid registers (`cellos`, `violas`, `contrabass`, octave-3 `harp`/`guitar_nylon`) and apply a gentle `sfx.lp(..., 3600)` warmth roll-off on the music bed.
   - Write `music.wav` (`48 kHz` stereo `PCM_16` with `S.room(raw_mix, size=0.62, mix=0.22)`) and `sfx_events.json` (`10-14` synced foley hits).

---

## 3. Phase 2: Guarded Assets, AI Depth Maps & 2D-CC Slicing `[Shared Assets; Depth Maps Shorts 9:16 Only]`

1. **Verify `gflow` credit balance first (`gflow credits user`), then generate painted worlds & character sheets (`gflow_batch_gen.py`):**
   ```powershell
   python .agents/skills/hubz-story-skill/scripts/gflow_batch_gen.py --manifest projects/season-<N>/<ep>/art_raw/manifest.json
   ```
   - Automatically checks Flow credit balance before generation, right after the first newly created image, and at completion (`CREDIT_CHARGE_ABORT` exit `2` if any credit is deducted).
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
4. **2D-CC Sprite Slicing & QA Gate 1:**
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
  - **100% Real 3D PBR Stages (Recommended Default for All Season 2 Shots):** Combine `assets/Hubz3DWorlds.tsx` (`<WorldAtmosphere3D preset="..." />` + `useProceduralPBRTextures(...)` + bespoke episode 3D stage geometry in `<Ep>World3DStages.tsx` + `<LemoPostFX3D enableAO aoSamples={8..12} enableDof dofSamples={16..24} />`) with `<PaperCutSprite3D />` characters. `LemoDofAOScenePass` runs a 3-pass split (opaque 3D world -> GTAO multiply on opaque world ONLY -> depth-tested composite of transparent `PaperCutSprite3D`/scrolls/particles -> anti-bleed Spiral DoF + Bloom + OutputPass) guaranteeing zero rectangular AO boxes and zero background AO bleed on white stickman heads. Optional fallback for legacy painted depth shots: `<LivingMultiplaneWorld25D />`.
  - **2D Fallback Backdrop:** `<PanoramicBackdrop3D radius={18} height={22.0} y={2.6} />` + `<MatchedGround3D opacity={0.22..0.30} />` + `<DepthLayer3D />`.
  - **Y-Billboard 2D Character for 3D Shots:** `<BillboardSprite3D texture aspect height position camPos flipX? scaleY? emissiveBoost? castShadow? />` (always faces `camPos` deterministically around Y).
  - **Standard 2D Plane Actors:** `<AnimatedWalkActor3D />` (`calcStrideSpeed()` + `walkXAt()`), `<AnimatedActingActor3D />` (`poseChangedAtSec`, `voAmp`), `<PropOrSilhouette3D />`.
  - **Environmental Motion & Atmospheric FX (30 fps):** `<CameraRig3D pos lookAt fov? shakeAmp? rollDeg? driftAmp? />`, `<WindSwayMesh3D />`, `<LivingFlame3D baseLock={0.68..0.76} />`, `<AnimatedFXSprite3D />`, `<SunbeamsFX color? opacity? />`, `<WindDustFX />`, `<RollingMist3D />`, `<SmoothRain3D />`, `<LivingSmoke3D />`, `<DriftingLeaves3D />`, `<SoftMercyMotes3D />`, `<ForegroundParallax3D />`.
  - **Post-Processing & Transitions:** `<CinemaPostFX3D focus? aperture? maxCoc? bloomStrength? bloomThreshold? bloomRadius? enableDof? />` (lightweight 2.5D default), **`assets/Hubz3DWorlds.tsx`** (`<WorldAtmosphere3D preset="desert-monument"|"volcanic-ash"|"deep-monochrome"|"abyss-ocean"|"cosmic-void"|"clean-editorial" />` with `PMREM` IBL + Sky Backlight Dome + `FogExp2` + `2048px` 3-point rig + mist, `<LemoPostFX3D />` MIT port of `lemo-opuscar/core/three/post.js` with `MSAA 4x HalfFloat` + layer-isolated 3-pass `GTAOPass` + anti-bleed spiral DoF + `ssaa?: 1|1.5|2` + `UnrealBloomPass` + aspect-aware linear grade/`fade` + `OutputPass` + post-tonemap sRGB grain + full GPU pass disposal, `useProceduralPBRTextures`, `<Stickman3D />`, `<SteppedMasonryPyramid3D />`, `<PaperCutSprite3D />`, and `<SepiaArchivalGradeOverlay />`), `<SceneTransitionOverlay cues={SceneTransitionCue[]} />`, `<CinemaFinishOverlay />`.
  - **Season 2 & Long-Form Reusable Lemo-Class Visual Modules (`assets/`):**
    - **`assets/HubzWhiteboardCard.tsx` (Long-Form 16:9 Clean Off-White Presentation Card):** Lightweight pure-2D DOM/SVG cream/off-white (`#F8F6F0`) presentation card with episode-coded header themes (`amber`, `navy`, `teal`, `crimson`, `emerald`, `slate`), instant frame-0 visibility (zero blank card stalls), built-in `items`/`bars`/`callout`/`split`/`steps` layouts, bottom subtitle safe-zone guard (`bottomSafePx >= 110`), and small bottom-right primary-source citation line. Unmount `<ThreeCanvas>` during full-frame whiteboard beats so Intel iGPU/CPU renders fly at `40-60 fps`.
    - **`assets/HubzDataSketch.tsx` (V2 Living One-Take Engine):** Reusable `16:9` & `9:16` cream-paper hand-drawn chart (`lemo-opuscar/styles/dataviz` MIT adaptation: world-space 2D camera `applyCam`/`w2s`/`s2w` with `2.35x` close-up open -> live pencil tracking + frozen Y-axis strip -> creeping Dutch roll -> 2-frame punch-in + shake + permanent red torn ceiling scar + pencil recoil & 3D end-over-end `blue -> red` flip + 4-click ratchet rescale -> full-view pull-out -> staggered `morph-stripes` sweep; paired with `scripts/audio_engine/dataviz_sonify.py` `render_dataviz_stem(..., axis_grow_sec, morph_sec)`).
    - **`assets/HubzArchiveLoupe.tsx`:** Backlit light-table (`#F7F9FB`) upgrade for `ProofClipCard` (`archive-lighttable` craft) with animated `2.6x` optical magnifying loupe, landing shadow, signal highlight band, and pinned catalogue reading plate. Use strictly on sharp readable documents, webpage proofs (`proofs/*.png`), or high-contrast archival photos (never dark AI illustrations).
    - **`assets/HubzEvidenceDesk.tsx`:** Cold dark forensic comparison board (`#0B0C0E`, single `#FF4A2E` signal accent, `visual-investigation` craft) with embedded synchronized clock readout, greyscale source framing, left-to-right red `multiply` quote highlight, and animated `✓` / `TERBANTAH` / `≈ BELUM TERBUKTI` verdict stamps (ideal for skeptic pushback & myth debunking).
    - **`assets/HubzCrowdSim.tsx`:** Warm lab-board agent crowd simulation (`pip-simulation` craft) where 50-100 expressive mini-agents wander organically then march into stacked bar columns (`1` agent = `1` individual sample, ideal for Indonesian population/survey stats).
    - **`assets/HubzCharacter3D.tsx` (Full-3D Pure-Black Bezier Stickman Rig):** Reusable 3D protagonist/crowd actor with continuous `QuadraticBezierCurve3` + `TubeGeometry` black stick limbs, choreographed shot-local `dt = sec - shotStart` acting envelopes, hip-pivot sway, overlapping head sway, `reaction_nod`, squash-stretch, inverted-hull outlines, UV-aligned head (`SphereGeometry` `rotY = -Math.PI/2`) and torso (`CapsuleGeometry` `rotY = Math.PI`), and 30fps audio-driven lip-sync (`lipOpen`, `lipShape`, `voiceEnergy` from `lip_sync.json`, strictly gated by direct-dialogue `talkRanges`). Always keep `InstancedMesh` props with `frustumCulled={false}` and `useLayoutEffect` matrix initialization so frame 0 renders reliably.
    - **`assets/HubzCaptionID.tsx` (Indonesian DP Semantic Subtitles & Numeral Normalizer):** Drop-in `buildIndonesianSemanticChunks(WORD_POP)` + `<HubzCaptionID />` component that collapses spoken Indonesian numbers into crisp numerals (`2026`, `27.000`, `3,57`, `14`, `20`, `5 tingkat`, protecting `segi lima`) while preserving full word-highlight timing and preventing broken prepositions or orphan vocatives.
    - **`assets/HubzMapDive3D.tsx`:** Reusable R3F 3D `128x128` ridged-multifractal terrain relief (`map-explainer` craft) with aligned PBR satellite/topographic maps (baked low-sun shadows + Sobel normal + land/sea roughness, plus optional external `albedoTexture`/`normalTexture`), zero-penetration draped twin-lane glowing amber routes (`160` surface-hugged steps), and optional clean coordinate `pins`.
  - **Fast Deterministic Patch-Splice Renders:** Because Remotion frames are deterministic (`sec = frame / fps`), after targeted framing/subtitle fixes you can re-render ONLY the changed hard-cut frame ranges (`--frames=A-B --muted`), splice segments via FFmpeg `trim=start_frame:end_frame` + `concat`, verify exact `totalFrames` with `ffprobe`, and re-master with `master_mux.py` (cutting iteration time from 10+ minutes to ~2-3 minutes).
  - **LemoPostFX3D Pass 3 Background Guard:** `Hubz3DWorlds.tsx` nulls `this.scene.background` inside Pass 3 (`try/finally`) so Three.js `WebGLRenderer.render()` never wipes Pass 1 opaque color during transparent overlay compositing.
  - **Season 2 Source Card & Captions:** `<SourceCard pillar="sejarah"|"sains" source detail startSec endSec note? topPx? />`, `<SmartKaraokeCaption words={WORD_POP} accentWords={ACCENT_WORDS} maxWords={3} maxChars={24} bottomPx={410} />` (**default 3-word karaoke phrase caption**, placed at `bottomPx={400..420}` so it stays strictly above the `380px` Shorts/Reels/TikTok bottom UI danger zone verified via `contact_sheet.py --grid shorts`, with auto-fit `54px/48px/44px`, `gap: 22`, `#FFD700` active highlight & `#1A1A2E` outline: never splitting across punctuation or `>=0.35s` pauses; legacy 1-word `<WordPopCaption />` kept for fallback), `<BrandWatermarkOverlay />` (do NOT render inside video).
- **Animation Clocks, Stride Calibration & UI Motion:**
  - Keep character sprites on **twos (`12 fps`)**, camera/parallax/shaders/particles on **ones (`30 fps`)**.
  - Walk/run cadence: `9-10 fps` solemn, `12 fps` standard walk (`strideRatio ~0.65`), `14-16 fps` urgent jog (`strideRatio ~1.05`). Feet slide backward -> raise `vx` or lower `cycleFps`; feet ski forward -> lower `vx`.
  - UI/card motion: use `spring()` or eased bezier with clamp (linear strictly for continuous pans); combine opacity + translateY + scale over `15-20` frames entrance and `8-10` frames exit.
- **Strict `sprite_dims.json` Aspect Lookup (Anti-Squish Guard):** `slice_and_key_sprites.py` saves cycle aspect ratios under the cycle prefix key (e.g., `DIMS["host_v2"]`, NOT `DIMS["host_v2_0"]`). NEVER use silent fallback constants like `?? 0.62` that silently stretch heads; assert/require the exact `sprite_dims.json` key so Stickman heads always stay 100% circular.
- **100% All-Shot `9:16` Calibration Gate & 5-Point Visual Defect Rejection (QA Gate 2):** First run static 3D hygiene check `python .agents/skills/hubz-story-skill/scripts/qc_pixel_scan.py --audit-3d projects/season-<N>/<ep>/remotion/src`. Then render native `9:16` calibration stills covering **EVERY distinct shot in the episode** (always explicitly verifying all 4 high-risk 3D targets: (a) closest character-to-wall/floor shot for leg sinking, (b) closest 2-character shot for hat-brim `dx >= 1.0` & `pat-shoulder` arm height, (c) wide monument/architecture shot for zero stacked overhang, and (d) every science cutaway shot for flush strata contact, bedrock base, and full left/right `9:16` margins) via `--browser-executable=<cached chrome-headless-shell.exe>` and visually inspect EVERY still against the **5-Point Visual Defect Hard-Reject Gate**: (1) **Zero character sinking/clipping/edge-crop** (no torso/head buried behind tables/blocks, no hat/arm penetration, no half-cut speaking characters at `9:16` edges); (2) **Zero primitive-box hero assets or mid-air stacked overhang** (no iconic object built from 1-3 untextured cubes/cylinders/cones, no circular tier overhanging past a narrower rectangular tier); (3) **Literal context-grounded science dioramas** (mechanism named in VO is physically legible with flush layers, bedrock base, organic fluid droplets/dashes, and clean `9:16` margins, never abstract colored rings, floating air gaps, or stiff blue ruler bars); (4) **Zero recycled static hero shots** across distinct events; (5) **Zero giant center placards** blocking the hero subject. If ANY shot fails, fix the 3D code and re-calibrate BEFORE full render.
- **Windows PowerShell Remotion `--props` Rule:** When passing JSON props to `npx.cmd remotion still` (e.g., `hideCaptions: true` for clean thumbnails), Windows PowerShell 5.1 strips inner quotes from inline `--props='{"hideCaptions":true}'`. Always write a temp file (`Set-Content -Path 'props_hide.json' -Value '{"hideCaptions":true}' -Encoding ascii`), pass `--props="props_hide.json"`, and delete the temp file after rendering.
- **Three.js / R3F Performance, Toon & `.glb` Asset Hygiene (Adopted from `threejs-*` r186 Skills):**
  - **Compress Every CC0 `.glb` Before Import:** Run `npx @gltf-transform/cli optimize model.glb model.opt.glb --compress draco --texture-compress webp --texture-size 1024` (always run `optimize`/`draco` LAST; use `npx gltfjsx model.glb --transform --types` for editable TSX room props; import loaders from `three/addons/...`, never deprecated `three/examples/jsm/...`).
  - **Zero Shader-Recompile Stalls Across Shots:** Never mount/unmount lights or toggle `castShadow` between shots (forces Three.js to recompile every lit material's shader); keep one fixed light rig and switch lights via `intensity={0}`.
  - **Fast Shadows Without Acne:** Use `shadows="percentage"` (`THREE.PCFShadowMap`, NOT deprecated `PCFSoftShadowMap`), set `shadow.normalBias = 0.02` & `shadow.bias = -0.0001` with tight shadow-camera bounds, freeze static scenery shadows (`light.shadow.autoUpdate = false; light.shadow.needsUpdate = true`), and prefer cheap radial-gradient floor contact blobs (`y = 0.001`, `depthWrite: false`) or baked `<ContactShadows frames={1} />` on non-hero furniture.
  - **Cut Draw Calls & Avoid Hidden Double-Passes:** Use `InstancedMesh` / drei `<Instances>` for repeated rain streaks, trees, tiles, or houses, `BufferGeometryUtils.mergeGeometries` for static scenery sharing a material, and `matrixAutoUpdate = false` on static meshes. Avoid `MeshPhysicalMaterial` `transmission > 0` (re-renders the entire opaque scene a second time every frame) and set `forceSinglePass: true` on `transparent` + `DoubleSide` meshes.
  - **Crisp Cel-Shaded Toon Recipe (`MeshToonMaterial`):** Build a 3-step `DataTexture(new Uint8Array([110, 195, 255]), 3, 1, THREE.RedFormat)` with `NearestFilter` (keep default linear color space for scalar maps; set `THREE.SRGBColorSpace` ONLY on color maps / `CanvasTexture` albedo).
  - **Leak-Free Disposal on 25,000-Frame Renders:** `material.dispose()` does NOT dispose its textures and R3F never auto-disposes `<primitive object={...} />`; always dispose procedural `CanvasTexture`s/geometries in `useEffect` cleanup and reuse module-level `Vector3`/`Matrix4` scratch objects outside per-frame loops.

---

## 5. Phase 4: Audio Mix, Broadcast Mastering (`master_mux.py`) & QA Gates 3-4 `[Shared Shorts & Long-Form]`

1. Mix VO + `music.wav` + `sfx_events.json` via `python .agents/skills/hubz-story-skill/scripts/addmusic.py -i <video> -m <music.wav> --music-volume 0.24 --duck --duck-ratio 2.5 --duck-attack 40 --duck-release 650 --events <sfx_events.json> -o <mixed.mp4>` (or custom 48 kHz stereo `mix.wav`).
2. **Broadcast Mastering (`master_mux.py`, MIT pattern from `lemo-opuscar/core/render/mux.sh`):**
   ```powershell
   python .agents/skills/hubz-story-skill/scripts/master_mux.py `
     --video projects/season-<N>/<ep>/out/raw.mp4 `
     --audio projects/season-<N>/<ep>/audio/final_mix.wav `
     --out projects/season-<N>/<ep>/out/<ep>-v6-final.mp4 --fps 30
   ```
   - Runs two-pass linear `loudnorm` (`-14.0 LUFS` / `TP -1.2`) + `192 kHz` 4× oversampled `alimiter` with **`latency=1`** (compensates 10 ms look-ahead so SFX stay frame-exact) + automatic up-to-3× AAC true-peak guard (`<= -1.0 dBFS`) + WAV header truncation check.
3. **Burned-In Subtitle `.srt` Naming:** Because captions are burned into the video, name any exported subtitle file `subtitles_id.srt` (never identical to `<ep>-v6-final.mp4`) so desktop players do not render duplicate captions.
4. **Reading-Time & Mobile Text Floor:** Every on-screen evidence card or infographic text block must remain readable for at least `max(1.5, non_space_chars / 15 + 1.5)` seconds, stay `>= 24px` (`>= 32px` for secondary labels at 1080p), and avoid 1-word orphan wrap lines on large headlines.
5. **QA Gate 3 (Mandatory Pixel Leak + Render/Motion/Loudness QC):** Run BOTH:
   - `python .agents/skills/hubz-story-skill/scripts/qc_pixel_scan.py --video <mp4>` (pass `--ignore-sec` only for verified intentional full-black transitions) -> `QC_CHECK_PASS`.
   - `python .agents/skills/hubz-story-skill/scripts/qc.py --render <mp4> --max-still 3 --ignore-bottom-pct 28` (Shorts `9:16`) OR `--max-still 8 --ignore-bottom-pct 22` (Long-Form `16:9`) to verify `-14.0 LUFS` / `<= -1.0 dBTP`, zero black gaps `>= 0.5s`, zero empty frame-0, zero unintended frozen backgrounds (masking burned-in karaoke subtitles via `--ignore-bottom-pct` so subtitle motion cannot hide a frozen scene), and vertical `2s` opening motion/audio. Use `qc.py` strictly in read-only audit mode (never `--fix`, since mastering belongs to `master_mux.py`; never `--layout`, since `qc_layout.mjs` is not bundled). Optionally run `scripts/sync_check.py` for frame-exact SFX onset checks (`<= 0.1s`).
6. **QA Gate 4 (Safe-Zone Sheet, Transition Strip & Fresh-Eyes Critic):**
   - Generate the visual sheet with platform safe-zone overlay: `python .agents/skills/hubz-story-skill/scripts/contact_sheet.py <mp4> -o <out.png> --at "<16_to_20_timestamps>" --cols 4 --grid shorts` (or `--grid tiktok` / `--grid 16x9`), plus optional `--transitions [--beats remotion/src/beats.json]` (`3` frames/cut: before, cut, after) to catch ghost overlaps or leftover labels.
   - Audit every sheet against the **9-Point Sheet Checklist + 5-Point Visual Defect Gate**: (1) Frame `0` hooks immediately (zero dark empty lead-in); (2) zero text clipped at frame edges, invading red safe-zone UI danger areas, or blocking hero landmarks with giant center plaques; (3) balanced framing with zero characters sunk/clipped into tables/props and zero speaking characters sliced at `9:16` edges; (4) secondary text readable on a phone; (5) neighboring panels visibly progress with zero recycled identical static hero shots across distinct events; (6) transition panels free of ghost double-text or blank flashes; (7) ending stays alive (not frozen for the final 2s); (8) layout varies across consecutive scenes (max 2 consecutive front talking-heads; every science cutaway shows literal mechanism + environmental layers, never bare boxes or abstract rings in a void); (9) consistent palette, PBR textures, fonts, and character scale end-to-end.
   - **Fresh-Eyes Critic Policy:** Build all scenes of an episode in one coherent agent pass (avoid splitting scenes across parallel builders, which causes seam/palette drift). On major releases or near-final cuts, optionally delegate a single **fresh-eyes critic subagent** given ONLY the script/brief and rendered contact sheet PNG to flag the 5 worst visual flaws.
   - **Optional External Pacing Check (`givemotion analyze`):** When benchmarking pacing or motion smoothness against a reference MP4 (works on any `.mp4` without migrating off Remotion), optionally run `npx givemotion analyze <final.mp4> --motion [--compare <ref.mp4>]` (engaging cuts change `26-40%` of the frame per `0.5s`; flat slide decks sit around `12-22%`).

---

## 6. Long-Form 16:9 Production Standard (`projects/longform/`) `[Long-Form 16:9 Only]`

Proven pipeline (`13-15.5` min, `1,650-2,000` words @ `122-134 WPM`, `1920x1080 @ 30 fps`) tuned for fast local rendering on Intel iGPU / `16 GB RAM` laptops. Do NOT run Shorts defaults (`--chunk-lines 0`, `align_vo.py --target-wpm 133`, `depth_map_gen.py`, `HubzV6Engine.tsx`, or heavy `LemoPostFX3D` GTAO/DoF) on Long-Form episodes:

- **Visual architecture (`~60%` Lightweight 3D + `~40%` Clean 2D Whiteboard Cards):** Use **`HubzCharacter3D.tsx`** + reusable lightweight Indonesian 3D room sets (`kamar`, `dapur`, `kantor`, `jalan kompleks`, `RS`) built with CC0 `.glb` props (`useGLTF`) and clean fast toon lighting (NO `GTAOPass`, NO `Spiral DoF`, NO `4x MSAA HalfFloat`), interleaved with **`assets/HubzWhiteboardCard.tsx`** off-white presentation cards (unmounting `<ThreeCanvas>` during card beats so 40% of frames render as ultra-fast pure 2D DOM/SVG), plus optional `<HubzDataSketch />` / `<ProofClipCard />`.
- **Hook motion & anti-boredom pacing (`max 8-10s per visual state`):** Keep `0:00 - 0:30` high-energy (`32-35%` active motion, `4-6` visual cuts). Never leave a whiteboard card blank waiting for text (render header + first element live on frame 0; target `< 13%` static bins) and never append a 60-second silent bibliography slideshow at the end of the MP4.
- **Literal visual-to-narration sync & word triggers:** Every concrete prop or action named in narration gets a visible 3D prop, acting pose (`HubzCharacter3D`), or dedicated whiteboard visual triggered from `word_pop.json` timestamps. Keep bottom micro-subtitles strictly inside `bottomSafePx` so they never collide with card labels.
- **Scene-adaptive VO delivery (`122-134 WPM`):** Keep locked `gemini-3.8-flash-tts` voices (`#1 id-id-assistant-1` and `#5 id-id-storyteller-1`), adapting `speech_metadata.style` gently per chapter mood (engaging 45s trailer, warm storytelling, dramatic Act 3 crisis, calm reflective outro) with natural breathing pauses. Generate in speaker-pure chapter chunks with per-chunk RMS loudness matching, chunk-local Whisper alignment, and `scripts/extract_lipsync.py` for 30fps `HubzCharacter3D` lip-sync.
- **Optional primary-source screenshots:** Run `python .agents/skills/hubz-story-skill/scripts/capture_proofs.py --md <obsidian-lf.md> --out-dir projects/longform/<ep-slug>/remotion/public/proofs` (captures real institutional webpages via `chrome.exe --headless=new --user-data-dir=<temp>`, crops `1280x840`) whenever showing direct webpage proofs alongside whiteboard cards.
- **Script extraction & pre-TTS lint:** Run `python .agents/skills/hubz-story-skill/scripts/extract_longform_script.py --md <obsidian-lf.md> --out projects/longform/<ep-slug>/script.txt` before spending TTS quota (verifies `0` digits in spoken lines, `0` stiff textbook tells, `0` em/en dashes, `1,600-2,200` words, sequential spoken lines, and column-0 Pinned Comment).
- **Fast local Remotion render (CPU / Intel iGPU, `16 GB RAM`):** Avoid CSS `filter: drop-shadow` on animated layers and `<svg><pattern>` grids. Unmount `<ThreeCanvas>` during pure 2D whiteboard card beats, skip `LemoPostFX3D` GTAO/DoF, apply the Section 4 Three.js hygiene rules (`gltf-transform` Draco+WebP `1024px`, fixed light rig toggled via `intensity`, `InstancedMesh` for repeats, frozen static shadows / contact blobs, `MeshToonMaterial` gradientMap), render with cached `chrome-headless-shell.exe` using `--concurrency=8 --image-format=jpeg --jpeg-quality=90 --muted --gl=angle`, then mux 48 kHz audio with `master_mux.py` (`-14.0 LUFS`).
- **Obsidian mirror (Gate 1):** Save the complete blueprint and chaptered script to `Hubz/Ngonten/Script/Longform/<ep-slug>.md` in the local Obsidian vault alongside `projects/longform/<ep-slug>/script.txt`.
