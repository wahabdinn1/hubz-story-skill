# Hubz Story (`v1.5.0`): Visual & Sonic Style Bible (`STYLE.md`)

> **Scope Boundary:** **Section 1** is shared channel DNA across Shorts `9:16` and Long-Form `16:9` (with Shorts-only engine rules explicitly tagged). **Sections 2-4 are `[Shorts 9:16 Only]`**. For Long-Form `16:9` (`--pillar longform`), follow `references/profiles/longform.md` and `references/TECHNIQUE.md` Section 6 after reading Section 1.

Channel identity for **Hubz Story**. Keep core channel DNA identical across seasons so viewers recognize *Hubz Story* in `0.5` seconds, while cleanly distinguishing **Sejarah Dunia**, **Sains Populer**, **Islamic**, and **Long-Form** via controlled color-coding and visual modes.

---

## 1. Shared Channel DNA (Never Change Across Seasons)

1. **Consistent Host Character (`White-Glove Stickman`):**
   - Pure smooth round white stickman head (`#FFFFFF`, crisp dark charcoal ink outline, expressive minimal black cartoon eyes, brows, and mouth; NO realistic human skin faces, noses, or ears), slender dark limbs, crisp white cartoon gloves, and period/topic-appropriate shoes or boots.
   - **Thematic Wardrobe Adaptation:** Keep the exact same head, limbs, and white gloves, and swap only the outfit per episode:
     - *Sejarah Dunia:* ancient Egyptian linen tunic, Roman toga, 1912 coat/sailor cap, Ming-era traveler cloak, 1989 jacket, Venetian doctor cloak (stylized, non-gory).
     - *Sains Populer:* sleek stylized white-glove astronaut helmet/suit (open visor showing classic stickman face), lab coat & goggles, explorer field vest, or cozy modern hoodie.
   - **Official Hubz Core Cast (`assets/HubzCharacter3D.tsx`, `[Shorts 9:16 Full-3D Parable]`):** Reuse **4 consistent recurring characters** across episodes so viewers recognize the cast in `<0.5s` (never invent random one-off names on everyday/modern science & history stories):
     1. **`Aji`** (`preset="aji"`, hoodie biru bertali kuning): skeptis, penasaran, kadang sok tahu di awal lalu sadar lewat fakta.
     2. **`Pak Joko`** (`preset="pak-joko"`, topi lapangan/seragam senior + kumis tipis): mentor senior tenang, berpengalaman, membuktikan lewat tindakan & data.
     3. **`Cindy`** (`preset="cindy"`, jas lab putih / rompi riset teal): peneliti/ilmuwan/arkeolog tajam yang menjelaskan mekanisme nyata dengan bahasa santai.
     4. **`Sari`** (`preset="sari"`, kaus/kemeja coral kasual atau batik): teman nongkrong realistis dan membumi di situasi keseharian Indonesia.
     *(Historical Era Exception: For true historical/tragedy episodes set in a specific past era such as 1912 Titanic, 1377 Ragusa, 1989 Berlin Wall, or 1945 Hiroshima, keep real historical or era-authentic names instead of inserting the modern cast.)*
   - **Full-3D Bezier Stickman Rig (`assets/HubzCharacter3D.tsx`):** Pure sleek black 3D Bezier limbs (`QuadraticBezierCurve3` + `TubeGeometry`: never bulky colored jacket sleeves or boxy shoes), inverted-hull dark outlines, warm-cream `#FAF4E7` heads (`SphereGeometry` `rotY = -Math.PI/2`), dead-center costumed bean torsos (`CapsuleGeometry` `rotY = Math.PI`), choreographed shot-local `dt = sec - shotStart` acting (anticipation -> strike -> settle, hip-pivot sway, overlapping head motion, `reaction_nod`), and 30fps audio-driven Indonesian vowel lip-sync (`scripts/extract_lipsync.py` + `talkRanges` gating).
   - **Official 3D Mascot Finale (`Hubz Branding v2`, `[Shorts 9:16 Smart Hybrid]`):** Close Smart Hybrid Shorts episodes with `<Stickman3D pose="lantern" showLantern />` (`assets/Hubz3DWorlds.tsx`) matching `projects/brand-hubzstory/out/hubz-dp-v2-consistent.png`: bald matte-ivory stickman head (`#E8E4DA`, `roughness 0.58`, no hat as default), subtle charcoal cel-ink outline, flared cream linen A-line tunic (`#DDD0B6`, `roughness 0.90`) with wide short sleeves, matte white gloves, and a gently glowing 3D brass golden lantern (`emissiveIntensity ~0.86`, `pointLight intensity 2.4`: warm and readable with zero harsh white glare on cheek or glass). *(For Full-3D Parable Shorts, close with a warm golden-dawn bookend callback shot of the named protagonists. For Long-Form `16:9`, close with the humble peer `StickmanActor` outro per `references/profiles/longform.md`.)*
2. **Unified Line & Paint Language:** Dark charcoal ink outlines + warm watercolor-cel shading + subtle film grain. **`[Shorts 9:16 Only]`:** `CinemaFinishOverlay` + 3-pass `LemoPostFX3D` (`GTAOPass` + anti-bleed Spiral DoF + selective `UnrealBloomPass`). **`[Long-Form 16:9]`:** Hybrid 2D/2.5D `StickmanActor` + Motion Graphics + `ProofClipCard` + `JourneyHUD` (no `HubzV6Engine.tsx` / `LemoPostFX3D`).
3. **Typography, Captions, On-Screen Colors & Clean Frame:**
   - **On-Screen Brand Lock:** Keep ALL on-screen UI overlays, `SourceCard` badges, infographics, and progress rails locked to the permanent Hubz Story channel palette: **Gold `#FFD700` + Deep Navy `#1A1A2E`**. Terracotta (`#b5502a`) and Teal (`#0f766e`) are strictly **internal Obsidian tracker tags**, never on-screen color overrides.
   - **Visual-First Clean Frame (`[Shorts 9:16 Only]`):** Omit permanent top clock bars, redundant top text banners, and `<BrandWatermarkOverlay />` inside vertical Shorts/Reels. Keep comparison/diagram cards elevated (`top: 145-310px`) so the 3D scene below stays unobstructed.
   - **Indonesian Semantic Phrase Subtitles & Numeral Display (`assets/HubzCaptionID.tsx`):** Use `buildIndonesianSemanticChunks(WORD_POP)` + `<HubzCaptionID />` for Indonesian Shorts so captions split cleanly into natural `2-4` word phrases (never stranding prepositions like `di`, `yang`, `dari`, `jadi` at line ends or splitting compound nouns like `segi lima`, `Gunung Padang`), automatically render spoken Indonesian numbers as crisp numerals (`dua ribu dua puluh enam` -> `2026`, `dua puluh tujuh ribu` -> `27.000`, `tiga koma lima tujuh` -> `3,57`, `empat belas` -> `14`, while keeping idiomatic phrases like `segi lima` as words and leaving TTS audio unchanged), and highlight the active word in `#FFD426` with a thick dark outline. Legacy `<SmartKaraokeCaption maxWords={3} maxChars={24} bottomPx={320} />` remains available in `HubzV6Engine.tsx`.
4. **Narrator Voice (`gemini-3.8-flash-tts`, Locked Cast):** Use `gemini-3.8-flash-tts` (`v1beta/interactions` + `speech_metadata.style`): `hubz-id-male` (`id-id-assistant-1`, default), `hubz-id-female` (`id-id-storyteller-1`), and `hubz-id-duet` (`Host:`/`Wanita:` per-turn single-speaker locked timbre).
   - **Shorts `9:16`:** **`130-136 WPM`** via `--chunk-lines 0` + `align_vo.py` (`0.32s` routine breaths, `0.48s` question pauses, `0.70s` hook pause, `1.05s` Hush Silence).
   - **Long-Form `16:9`:** **`145-150 WPM`** via chapter chunks + per-chunk RMS matching + chunk-local Whisper alignment (`speech_metadata.style` adapted per scene mood).

---

## 2. Season 2 Color-Coded Pillar System `[Shorts 9:16 Only]`

| Attribute | Pillar A: **Sejarah Dunia** (`sejarah`) | Pillar B: **Sains Populer** (`sains`) |
|---|---|---|
| **Primary Accent Hex** | Terracotta `#b5502a` (highlight `#f0936b`) | Deep Teal `#0f766e` (highlight `#5ec9bd`) |
| **World Palette** | Warm ochre, terracotta, weathered sandstone, sepia dusk, crimson ember accents | Cosmic navy, deep teal, luminous cyan-gold, crisp studio parchment for diagrams |
| **Thumbnail Mode** | `make_thumbnails.py --clean` (`0` episode/source pills; `2-3` bold words, `0` title overlap) | `make_thumbnails.py --clean` (`0` episode/source pills; `2-3` bold words, `0` title overlap) |
| **SourceCard Label** | `SUMBER SEJARAH · <Source>` | `SUMBER SAINS · <Source>` |
| **Recommended Visual Mix** | **Smart Hybrid (`~70%` 2.5D + `~30%` 3D Hero):** Rich 2.5D illustrated historical worlds (`gflow_batch_gen.py` + `depth_map_gen.py` parallax + `<PaperCutSprite3D />`) for emotion, architecture & tragedies + bespoke 3D PBR Hero Cutaways/Maps (`WorldAtmosphere3D` + `LemoPostFX3D`) for technical revelations | **Smart Hybrid (`~65%` 3D Hero + `~35%` 2.5D):** Bespoke 3D PBR planetary globes, orbits, cutaways & physics simulations (`WorldAtmosphere3D` + `LemoPostFX3D`) + rich 2.5D illustrated human hooks & `<PaperCutSprite3D />` explanations |
| **Sonic Mood (`48 kHz`)** | Tense low `cellos`/`contrabass`, `timpani`, dark `nylon_guitar`/`guqin` pluck, swelling `violins` on revelations | Crisp `harp`/`marimba` or bright `pluck` pulse, warm `cellos` bed, solo `flute`/`chimes` on discoveries |

---

## 3. Smart Hybrid 2.5D / 3D Visual Rules & Accuracy Guard `[Shorts 9:16 Only]`

1. **Smart Hybrid Allocation (Right Medium Per Shot: Never Flat Slideshows, Never Plastic Low-Poly):**
   - **2.5D Cinematic Depth Parallax (`gflow_batch_gen.py` + `depth_map_gen.py` + multi-layer camera dolly + `<PaperCutSprite3D />`):** Use for emotionally rich human hooks, historical cities, atmospheric architecture, archival tragedy scenes, and storytelling beats where painterly lighting and organic detail outperform procedural primitives. **Vertical-Safe Centering Rule:** Prompt `16:9` hero focal subjects squarely inside the **center third** (the `9:16` vertical crop window) OR explicitly verify horizontal camera pan X in calibration stills so key props/doorways are never clipped off-screen. Every 2.5D shot MUST carry real depth parallax, foreground/atmospheric particles, or subtle camera dolly: never a static frozen image.
   - **Bespoke 3D PBR Hero Cutaways (`Hubz3DWorlds.tsx` + `WorldAtmosphere3D` + `<LemoPostFX3D />`):** Use whenever technical precision, spatial motion, or physical scale is the star (e.g., Titanic 16-compartment hull cutaway, jet engine combustion cross-section, Solar System light-day track, Black Hole photon sphere, Earth rotation/magnetosphere, orbital asteroid streams). Keep `gflow-cli` (`0` credits) focused on painterly backdrops, White-Glove Stickman acting sheets, archival artifacts, and CTR thumbnails.
2. **3D Stylized Cohesion & Lemo-Class Visual Polish (Anti-Plastic & Smooth-Normals Rule):**
   - Never ship bare untextured `BoxGeometry`/`ConeGeometry` 3D shots, and **never build organic clouds/smoke/ash/lava with non-indexed `IcosahedronGeometry`** (whose duplicate vertices produce flat-faceted low-poly rock polygons). Always use **indexed `SphereGeometry`** (or merged vertices) + deterministic fBM vertex displacement + `computeVertexNormals()` + procedural/CC0 PBR `map`+`normalMap`+`roughnessMap`, displaced heightmap terrain, detailed architectural geometry, `<WorldAtmosphere3D preset="..." />`, and `<LemoPostFX3D enableAO />`.
   - On character dialogue shots inside 3D stages, use `<PaperCutSprite3D />` with scene-matched `tintColor` (or native `<Stickman3D />` for pure-3D finale/wide shots); on pure technical cutaway/radar/diagram Hero shots, omit the character so the 3D subject commands 100% of the frame.
3. **Scientific Accuracy Guard (Critical for `sains`):**
   - Build 3D scientific components (Earth globe, El Nino currents, Black Hole accretion disk, Rayleigh scattering, magnetic field lines) **incrementally per episode** using verified institutional references (`NASA`, `BMKG`, `NOAA`, `ESA`).
   - Verify rotation direction (Earth rotates west-to-east), geographic placement (Indonesia, Pacific warm pool, South Atlantic Anomaly), and exact Indonesian labels.
   - Whenever astronomical or geological distances/sizes are compressed for vertical framing, display an explicit `note="Ilustrasi tidak sesuai skala"` on `SourceCard` or diagram caption.
4. **Crowd & Scale Rule:** Never clone 2 mirrored identical stickmen for a crowd/army/city; use `2` distinct foreground character variants + a `4-6` figure midground crowd sprite layered behind with subtle atmospheric haze.
5. **Optional `muse2api` Video B-Roll (`i2v`):** Reserve `3-6s` AI video strictly for organic environmental spectacle (volcanic ash plumes, ocean storm waves, asteroid impact clouds) seeded from a matching hand-drawn start frame so art style never breaks. Never use AI video for main stickman character acting or labeled scientific diagrams.

---

## 4. Prompt Formulas `[Shorts 9:16 Only]`

All Season 2 `0`-credit prompt recipes for historical worlds, scientific environments, thematic White-Glove Stickman outfits (`4f`/`8f`), crowds, and VFX sheets live in [`prompt-recipes.md`](prompt-recipes.md). Read `prompt-recipes.md` before authoring `art_raw/manifest.json`.
