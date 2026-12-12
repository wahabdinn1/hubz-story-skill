# Hubz Story (`v1.7.0`): Season 2 Prompt Recipes (`Nano Banana 2.1` / `muse2api`, `0` Credits)

> [!NOTE]
> **Scope (`[Legacy / Smart Hybrid 2.5D Only]`):** Resep prompt sprite 2D ini hanya dipakai jika episode memilih mode 2.5D Smart Hybrid. Untuk mode utama **Full-3D Parable Shorts** dan **Lightweight 3D Long-Form**, gunakan rig Three.js native (`HubzCharacter3D.tsx` + `Hubz3DWorlds.tsx`) dengan `0` sprite `gflow`.

Execute primary asset manifests via `scripts/gflow_batch_gen.py` (invokes `gflow.exe --model nano2 -n 1`, automatic `0`-credit guard) or optional `scripts/muse_media_gen.py`. Keep green chroma strictly `#00FF00` (zero green on clothes/props) and magenta chroma strictly `#FF00FF` (zero pink/magenta/purple on objects or glows).

---

## 1. Panoramic `16:9` Worlds Designed for 2.5D Depth-Mesh (`t2i`, `--aspect 16:9`)

Keep clear foreground-midground-background separation so `scripts/depth_map_gen.py` (`Depth Anything V2`) produces clean multi-plane 3D parallax with smooth lower foreground ground for real shadows:

### World History (`sejarah`: Terracotta / Ochre / Dramatic Atmosphere)
```text
Wide panoramic 2D storybook hand-drawn animated film background illustration, clean dark charcoal ink outlines, rich watercolor-cel shading, strong foreground-midground-background depth separation. NO people, NO characters, NO text, NO borders, NO watermarks. <Historical location & era, e.g., Giza plateau at golden dusk with giant limestone pyramid rising in midground, ancient stone causeway stretching smoothly across lower foreground, warm terracotta and ochre dusk sky with atmospheric dust haze.>
```

### Popular Science (`sains`: Deep Teal / Cosmic Navy / Crisp Clarity)
```text
Wide panoramic 2D storybook hand-drawn animated film background illustration, clean dark charcoal ink outlines, crisp watercolor-cel shading, rich atmospheric depth layers. NO people, NO characters, NO text, NO labels, NO borders, NO watermarks. <Scientific environment, e.g., dramatic twilight horizon above Earth's curved atmosphere transitioning from deep teal-blue daylight to starry cosmic navy space, clean uncluttered central composition for visual diagrams.>
```

---

## 2. Thematic White-Glove Stickman Base Character (`t2i`, `--aspect 1:1`, `#00FF00`)

Preserve 100% consistent Hubz Story head & hands while adapting wardrobe to the episode's era or scientific role:
```text
Full-body head-to-toe 2D cel-shaded animated STICKMAN character sprite with a clean smooth round pure-WHITE circular stickman head (bold crisp dark charcoal ink outline, simple expressive minimal black cartoon eyes, brows, and mouth; NO realistic human skin face, NO nose, NO ears), clean dark stickman arms and legs wearing CRISP WHITE CARTOON GLOVES on hands, dressed in <thematic outfit, e.g., ancient Egyptian linen tunic and leather sandals / stylized white space suit with open clear visor showing the round white stickman head / warm scientist lab coat with brown satchel and boots>, centered cleanly with generous margin on a completely solid flat pure #00FF00 bright neon green background. STRICTLY ZERO green color anywhere on clothes or props, NO ground shadow, NO text. Facing right in clean side-3/4 view.
```

---

## 3. White-Glove Stickman 8-Frame `12 fps` Walk/Run Pair (`i2i`, `--aspect 16:9`, `#00FF00`)

### Sheet A (`i2i --ref <char_base>`, Contact A -> Passing A -> Contact B -> Passing B)
```text
2D cel-shaded animated STICKMAN sprite sheet showing 4 evenly spaced full-body poses in a single horizontal row from left to right on a completely solid flat pure #00FF00 bright neon green background. Every pose shows the EXACT same white-glove stickman from the reference image (identical smooth round pure-WHITE circular stickman head, dark limbs, crisp white cartoon gloves, identical outfit, footwear, height, facing right in clean side profile). Generous empty green margin between all 4 figures so they NEVER touch, exact same horizontal ground baseline. STRICTLY ZERO green on clothes, ZERO grid lines, ZERO shadows, ZERO text.
Pose 1 (far left, Contact A): right leg striding forward heel down, left leg stretched back pushing off toe, left white-gloved arm forward, right arm back.
Pose 2 (center-left, Passing A): right leg straight vertically under body, left knee bent lifting foot passing forward, arms near sides.
Pose 3 (center-right, Contact B OPPOSITE): left leg striding forward heel down, right leg stretched back pushing off toe, right white-gloved arm forward, left arm back.
Pose 4 (far right, Passing B): left leg straight vertically under body, right knee bent lifting foot passing forward, arms near sides.
```

### Sheet B (`i2i --ref <sheet_A>`, Down A -> Up A -> Down B -> Up B)
```text
2D cel-shaded animated STICKMAN sprite sheet showing 4 evenly spaced full-body IN-BETWEEN Down and Up breakdown poses in a single horizontal row on a completely solid flat pure #00FF00 bright neon green background, matching the EXACT same white-glove stickman from the reference sheet (identical round white stickman head, outfit, white gloves, height, facing right). Generous empty green space between all 4 figures, exact same ground level, ZERO green on clothes, ZERO grid lines, ZERO shadows, ZERO text.
Pose 1 (far left, Down A): knees softly bent absorbing weight as front right foot plants flat and back heel lifts, white-gloved arms wide.
Pose 2 (center-left, Up A): right leg pushing off tall upward with left knee lifted high forward ready to step out, body tallest.
Pose 3 (center-right, Down B): knees softly bent absorbing weight as front left foot plants flat and back heel lifts, white-gloved arms wide.
Pose 4 (far right, Up B): left leg pushing off tall upward with right knee lifted high forward ready to step out, body tallest.
```

---

## 4. White-Glove Stickman 4-Frame Acting / Explainer Sheet (`i2i`, `--aspect 16:9`, `#00FF00`)
```text
2D cel-shaded animated STICKMAN sprite sheet showing 4 evenly spaced full-body emotional/explainer poses in a single horizontal row on a completely solid flat pure #00FF00 bright neon green background, matching the EXACT same white-glove stickman from the reference image with clear Line of Action and clean arm-from-torso silhouettes. Generous empty green space between all 4 figures, ZERO green on clothes, ZERO grid lines, ZERO shadows, ZERO text.
Pose 1 (far left, Curiosity / Observing): leaning slightly forward, one white-gloved hand near chin, intrigued raised brow.
Pose 2 (center-left, Explaining / Pointing): body angled 3/4 pointing one white-gloved hand upward/outward toward a visual diagram, animated speaking mouth.
Pose 3 (center-right, Shock / Realization): strong backward C-curve recoil, both white-gloved hands raised wide, wide astonished eyes and open O-mouth.
Pose 4 (far right, Reflective / Calm): relaxed balanced stance, one white-gloved hand over heart or open palm gesture, warm thoughtful expression.
```

---

## 5. Isolated Hero Props, Historical Artifacts & VFX Loops (`#FF00FF`)

- **Hero Prop / Artifact / Foreground Framing (`t2i`, `--aspect 1:1`, `#FF00FF`):**
  ```text
  Isolated 2D storybook hand-drawn animated film hero object (<carved limestone pyramid block on wooden sled / riveted steel hull section / golden Voyager 1 space probe / volcanic ash plume>), clean dark charcoal ink outlines, rich watercolor-cel shading, centered cleanly with generous margin on a completely solid flat pure #FF00FF bright neon magenta background. STRICTLY ZERO magenta, pink, or purple anywhere on the object, NO ground shadow, NO text.
  ```
- **4-Frame VFX Loop (`t2i`, `--aspect 16:9`, `#FF00FF`, slice with `"quad_grid": true`):**
  4 evenly spaced sequential horizontal frames (fire, ocean splash, volcanic smoke, glowing energy shimmer) with consistent bottom anchor on flat `#FF00FF`, zero magenta inside the effect, zero grid lines.
- **Wind-Swayable Environment Prop (`t2i`, `--aspect 1:1`, `#FF00FF`):**
  ```text
  Isolated 2D storybook hand-drawn animated film environmental prop (<tall golden wheat cluster / ancient desert date palm tree / hanging royal linen curtain / cloth banner>), clean dark charcoal ink outlines, warm watercolor-cel shading, centered cleanly on a completely solid flat pure #FF00FF bright neon magenta background. Clean grounded base edge (or clean top hanging rod edge for curtains) aligned flat so the upper foliage/fabric can sway naturally in wind for <WindSwayMesh3D>. STRICTLY ZERO magenta, pink, or purple anywhere on the prop, NO ground shadow, NO text.
  ```
- **Faceless Adab Back-View Silhouette (`--pillar islamic`, non-Prophet companions/crowds ONLY, `t2i`, `--aspect 1:1`, `#FF00FF`):**
  *(Per `references/profiles/islamic.md`, NEVER depict any Prophet or Angel face or body. Use this recipe strictly for dignified non-Prophet companions or crowd figures when narratively needed.)*
  ```text
  Isolated 2D storybook hand-drawn animated film illustration, clean dark charcoal ink outlines, warm watercolor-cel shading, centered cleanly with generous margin on a completely solid flat pure #FF00FF bright neon magenta background. STRICTLY ZERO magenta, pink, or purple inside the subject or glow. NO ground shadow, NO text. Full-body strict 100-percent back-view silhouette of <non-Prophet companion or traveler role> seen ONLY from directly behind, wearing <dignified period cloak>, soft warm golden-yellow rim light along cloak edges. STRICTLY ZERO face visible, completely faceless back view only.
  ```

---

## 6. Season 2 Visual & Lighting Dictionary (Hubz Story Original Recipes)

Pair `HubzInvestigationMoves.tsx` overlays (`#FFD700` / `#1A1A2E`) with era-appropriate cinematic lighting in `gflow` background prompts so every episode has distinct atmosphere without breaking channel cohesion:

| Episode Archetype | Lighting & Composition Recipe for `gflow` Prompts | Companion Remotion Native Move |
|---|---|---|
| **Ancient Megastructures (Giza, Great Wall, Rome)** | Low raking late-afternoon sun (`~20 deg`), dramatic monumental scale with tiny distant human silhouettes, dusty warm ochre rim light, clear sky upper third for evidence cards | `FreezeCircleMagnify` + `PyramidCutaway3D` / axonometric section |
| **Buried / Hidden Geography (Ahramat River, Maya Cities, Pompeii)** | Cool dusk or shadowed aerial ridge perspective with clear horizon separation, moody low-contrast midground ready for glowing radar overlays | `RadarMapRevealCard` (left-to-right clip reveal) + 3D terrain map |
| **Archival Turning Points (Papyrus Merer, Titanic 1912, Berlin Wall)** | Quiet interior lantern or tungsten desk glow, crisp charcoal ink edges, generous dark upper-canvas negative space for backlit quote cards | `ArchiveLightTableCard` (backlit line wipe + vertical light cursor) |
| **Myth-Busting & Engineering Failures (No Wheels, Titanic Hull, Black Death)** | Clean side-elevation or low-angle practical workshop light, clear separation between hero artifact and ground plane | `ThenVsRecordCard` (crimson strikethrough + verified record) |
| **Volcanic & Cosmic Events (Krakatau, Asteroid, Black Hole, Voyager 1)** | High-contrast volumetric particle glow against deep cosmic navy `#1A1A2E`, strong directional rim light, uncluttered center for scale zoom | Scale counter + glowing orbital/flow ribbons |
| **Ocean, Climate & Micro Science (El Nino, Salty Ocean, Dreams)** | Translucent teal caustic light or crisp biological cross-section lighting, clean gradient water/air zones with zero visual clutter in top 30% | Flow-line arrows + animated physical comparison diagram |
