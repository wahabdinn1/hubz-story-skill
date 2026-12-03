# Topic Profile: Popular Science & Earth/Space Phenomena (`--pillar sains`)

Load this profile whenever producing Popular Science, physics, geology, aviation, astronomy, climate, or neuroscience episodes (e.g., Anak Krakatau & Jet Engines, El Nino, Voyager 1, Black Holes, Earth's Magnetic Field, Rayleigh Scattering, Ocean Salinity, Dreams).

---

## 1. Institutional Source Verification (`<SourceCard />` + Live URL)

- **Authoritative Sources Only:** Verify every physical threshold, temperature, distance, and recent discovery live against primary scientific institutions (`NASA`, `ESA`, `NOAA`, `USGS`, `ICAO`, `BMKG`, `PVMBG`, `Smithsonian GVP`, peer-reviewed journals).
- **Consensus vs Open Hypothesis:** Clearly mark settled physics vs active hypotheses (e.g., theories of dreaming or future geomagnetic reversals).
- **Mandatory Live URL:** Every `SourceCard` entry in `TREATMENT.md` and script mirrors MUST carry `source` + `detail` + **live verified URL**.

---

## 2. Smart Hybrid Staging (`~65%` 3D PBR Hero + `~35%` 2.5D Human Hook) & Accuracy Guard

- **Hero 3D Technical Stages (`~65%`):** Build bespoke 3D PBR cutaways, topographic maps, tectonic cross-sections, planetary globes, or orbital/physics simulations inside `<Ep>World3DStages.tsx` with `WorldAtmosphere3D` + 3-pass `LemoPostFX3D`. Omit the Stickman completely on pure cutaway/map/macro shots so the scientific mechanism commands 100% of the frame.
- **2.5D Cinematic Human Hooks (`~35%`):** Use `gflow_batch_gen.py` + `depth_map_gen.py` parallax backdrops + expressive `<PaperCutSprite3D />` Stickman for relatable human openings, real-world everyday impact (e.g., coastal flooding, night-sky stargazing, terrace heat), and calm Act 5 reflection.
- **Physical Correctness Checks:**
  - Verify directional accuracy (e.g., Earth rotates west-to-east, subduction slab angle, jet engine intake -> compressor -> combustion -> turbine flow, geographic island positions).
  - Never use brick/masonry procedural textures (`sandstone`/`stone-masonry`) on natural terrain maps or geological strata — use `desert-sand` or `basalt-rock`.
  - Whenever planetary, geological, or microscopic scales are compressed for vertical 9:16 framing, include an explicit `"Ilustrasi tidak sesuai skala"` note on the top source pill or `<SourceCard />`.
- **Host Wardrobe:** White-Glove Stickman (`<PaperCutSprite3D />`) wearing topic-matched science gear (explorer field vest, lab coat & goggles, open-visor stylized astronaut suit, or modern hoodie). Close Act 5 with `<Stickman3D pose="lantern" showLantern />`.

---

## 3. Tone, Audio & Publishing Defaults

- **Voice (`scripts/gemini_tts_gen.py --pillar sains`):** Crisp, curious, energetic cinematic science narration (`130-136 WPM`, `0.70s` hook breath, `1.05s` Hush Silence right before the decisive physical reveal).
- **48 kHz Music Palette:** Crisp `harp`/`marimba`/`glass` pulse, warm `cellos` & `cellos_pizz` bed, `timpani` accents, `flute`/`violins` on discoveries + synced physical foley SFX (`sfx.py`).
- **Facebook Hook Rule (`scripts/fb_caption_gen.py --mode sains`):** Line 1 matches YouTube title verbatim, `<=200` chars body, `0` episode labels, `0` hashtags, `0` URLs in body.
- **Clean Thumbnail (`scripts/make_thumbnails.py --pillar sains --clean`):** Cross-blend two caption-free 3D frames (e.g., phenomenon + 3D cutaway) + pointing Host + 2–3 bold words + optional crisp numeric `--stat-badge` (e.g., `2.000°C`).
