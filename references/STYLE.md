# Hubz Story v6: Visual & Sonic Style Bible (`STYLE.md`)

Channel identity for **Hubz Story Season 2**. Keep core channel DNA identical to Season 1 so viewers recognize *Hubz Story* in `0.5` seconds, while cleanly distinguishing **Sejarah Dunia** and **Sains Populer** via controlled color-coding and visual modes.

---

## 1. Shared Channel DNA (Never Change Across Seasons)

1. **Consistent Host Character (`White-Glove Stickman`):**
   - Pure smooth round white stickman head (`#FFFFFF`, crisp dark charcoal ink outline, expressive minimal black cartoon eyes, brows, and mouth; NO realistic human skin faces, noses, or ears), slender dark limbs, crisp white cartoon gloves, and period/topic-appropriate shoes or boots.
   - **Thematic Wardrobe Adaptation:** Keep the exact same head, limbs, and white gloves, and swap only the outfit per episode:
     - *Sejarah Dunia:* ancient Egyptian linen tunic, Roman toga, 1912 coat/sailor cap, Ming-era traveler cloak, 1989 jacket, Venetian doctor cloak (stylized, non-gory).
     - *Sains Populer:* sleek stylized white-glove astronaut helmet/suit (open visor showing classic stickman face), lab coat & goggles, explorer field vest, or cozy modern hoodie.
   - **Official 3D Mascot Finale (`Hubz Branding v2`):** Close every Season 2 episode with `<Stickman3D pose="lantern" showLantern />` (`assets/Hubz3DWorlds.tsx`) matching `projects/brand-hubzstory/out/hubz-dp-v2-consistent.png`: bald matte-ivory stickman head (`#E8E4DA`, `roughness 0.58`, no hat as default), subtle charcoal cel-ink outline, flared cream linen A-line tunic (`#DDD0B6`, `roughness 0.90`) with wide short sleeves, matte white gloves, and a gently glowing 3D brass golden lantern (`emissiveIntensity ~0.86`, `pointLight intensity 2.4` — warm and readable with zero harsh white glare on cheek or glass).
2. **Unified Line & Paint Language:** Dark charcoal ink outlines + warm watercolor-cel shading + subtle film grain (`CinemaFinishOverlay`) + 3-pass `LemoPostFX3D` (`GTAOPass` + anti-bleed Spiral DoF + selective `UnrealBloomPass`).
3. **Typography, Captions, On-Screen Colors & Clean Frame:**
   - **On-Screen Brand Lock:** Keep ALL on-screen UI overlays, `SourceCard` badges, infographics, and progress rails locked to the permanent Hubz Story channel palette: **Gold `#FFD700` + Deep Navy `#1A1A2E`**. Terracotta (`#b5502a`) and Teal (`#0f766e`) are strictly **internal Obsidian tracker tags**, never on-screen color overrides.
   - **Visual-First Clean Frame:** Omit permanent top clock bars, redundant top text banners, and `<BrandWatermarkOverlay />` inside vertical Shorts/Reels. Keep comparison/diagram cards elevated (`top: 145-310px`) so the 3D scene below stays unobstructed.
   - **Smart 3-Word Phrase Subtitles:** Use `<SmartKaraokeCaption maxWords={3} maxChars={24} bottomPx={320} />` (`HubzV6Engine.tsx`) to group up to `3` consecutive words within a line with auto-fit sizing (`54/48/44px`, `gap: 22`) and live Gold `#FFD700` active-word highlight, automatically splitting on punctuation or pauses `>=0.35s`.
4. **Narrator Voice:** `Gemini 2.5 Flash TTS` `Charon` tuned to the Single Source of Truth sweet-spot (**`130-136 WPM`**, adaptive `atempo`, `0.32s` routine inter-line breaths, `0.48s` question pauses, `0.70s` hook pause, and `1.05s` Hush Silence).

---

## 2. Season 2 Color-Coded Pillar System

| Attribute | Pillar A: **Sejarah Dunia** (`sejarah`) | Pillar B: **Sains Populer** (`sains`) |
|---|---|---|
| **Primary Accent Hex** | Terracotta `#b5502a` (highlight `#f0936b`) | Deep Teal `#0f766e` (highlight `#5ec9bd`) |
| **World Palette** | Warm ochre, terracotta, weathered sandstone, sepia dusk, crimson ember accents | Cosmic navy, deep teal, luminous cyan-gold, crisp studio parchment for diagrams |
| **Thumbnail Pill** | `SEJARAH DUNIA` (Terracotta badge) | `SAINS POPULER` (Teal badge) |
| **SourceCard Label** | `SUMBER SEJARAH · <Source>` | `SUMBER SAINS · <Source>` |
| **Recommended Visual Mix** | **100% Real 3D PBR Stages** (`WorldAtmosphere3D` + `LemoPostFX3D` + bespoke 3D terrain/architecture/props) with expressive 2D `<PaperCutSprite3D />` characters (Toy Theatre / Paper Mario 3D) + pure 3D Hero macro/map shots | **100% Real 3D PBR Stages** (`WorldAtmosphere3D` + `LemoPostFX3D` + 3D globes/space/diagrams) with expressive 2D `<PaperCutSprite3D />` characters or native `<Stickman3D />` |
| **Sonic Mood (`48 kHz`)** | Tense low `cellos`/`contrabass`, `timpani`, dark `nylon_guitar`/`guqin` pluck, swelling `violins` on revelations | Crisp `harp`/`marimba` or bright `pluck` pulse, warm `cellos` bed, solo `flute`/`chimes` on discoveries |

---

## 3. Hybrid 2.5D / 3D Visual Rules & Accuracy Guard

1. **100% Physical 3D Worlds (Zero Flat Background Slideshows):**
   - Never rely on static `bg_*.png` pictures with subtle camera wobble for narrative shots. Build EVERY shot as a real physical 3D PBR stage (`WorldAtmosphere3D` + procedural PBR textures + sculpted terrain, architecture, water, moving vehicles/sleds, dynamic firelight/stars + sweeping 3D camera orbits/dollies) paired with `<LemoPostFX3D />`.
   - Keep `gflow-cli` (`0` credits) focused on expressive **White-Glove Stickman 2D character acting sheets**, **archival documents/scrolls**, and **CTR thumbnails**, while placing the characters directly inside the 3D world using `<PaperCutSprite3D />` (scissor-cut cream margin + feathered contact AO shadow). `LemoDofAOScenePass` automatically separates opaque 3D geometry (GTAO pass) from transparent sprites (depth-tested composite) so characters never cast rectangular AO boxes and never pick up background brick AO bleed.
2. **3D Stylized Cohesion & Lemo-Class Visual Polish (Anti-Plastic Rule):**
   - Never ship bare untextured `BoxGeometry`/`ConeGeometry` 3D shots. Every 3D shot MUST combine `assets/Hubz3DWorlds.tsx` (`<WorldAtmosphere3D preset="..." />` for `PMREM` IBL + `FogExp2` + `2048px` 3-point rim lighting + low mist, procedural or CC0 PBR `map`+`normalMap`+`roughnessMap`, and `<LemoPostFX3D enableAO />` for `GTAO` crevices + anti-bleed spiral DoF + bloom) matched to the episode's exact mood (`desert-monument`, `volcanic-ash`, `deep-monochrome`, `abyss-ocean`, `cosmic-void`, `clean-editorial`).
   - On character dialogue shots inside 3D stages, use `<PaperCutSprite3D />` with scene-matched `tintColor` (or native `<Stickman3D />` for pure-3D finale/wide shots); on pure technical cutaway/radar/diagram Hero shots, omit the character so the 3D subject commands 100% of the frame.
3. **Scientific Accuracy Guard (Critical for `sains`):**
   - Build 3D scientific components (Earth globe, El Nino currents, Black Hole accretion disk, Rayleigh scattering, magnetic field lines) **incrementally per episode** using verified institutional references (`NASA`, `BMKG`, `NOAA`, `ESA`).
   - Verify rotation direction (Earth rotates west-to-east), geographic placement (Indonesia, Pacific warm pool, South Atlantic Anomaly), and exact Indonesian labels.
   - Whenever astronomical or geological distances/sizes are compressed for vertical framing, display an explicit `note="Ilustrasi tidak sesuai skala"` on `SourceCard` or diagram caption.
4. **Crowd & Scale Rule:** Never clone 2 mirrored identical stickmen for a crowd/army/city; use `2` distinct foreground character variants + a `4-6` figure midground crowd sprite layered behind with subtle atmospheric haze.
5. **Optional `muse2api` Video B-Roll (`i2v`):** Reserve `3-6s` AI video strictly for organic environmental spectacle (volcanic ash plumes, ocean storm waves, asteroid impact clouds) seeded from a matching hand-drawn start frame so art style never breaks. Never use AI video for main stickman character acting or labeled scientific diagrams.

---

## 4. Prompt Formulas

All Season 2 `0`-credit prompt recipes for historical worlds, scientific environments, thematic White-Glove Stickman outfits (`4f`/`8f`), crowds, and VFX sheets live in [`prompt-recipes.md`](prompt-recipes.md). Read `prompt-recipes.md` before authoring `art_raw/manifest.json`.
