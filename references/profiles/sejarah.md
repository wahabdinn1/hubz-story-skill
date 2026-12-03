# Topic Profile: World History & Archival Tragedies (`--pillar sejarah`)

Load this profile whenever producing World History, archaeology, engineering heritage, or historical tragedy episodes (e.g., Great Pyramid of Giza, Pompeii, Titanic, Troy, Great Wall, Black Death, Berlin Wall, Hiroshima).

---

## 1. Primary Source Verification (`<SourceCard />` + Live URL)

- **Authoritative Sources Only:** Verify every historical date, measurement, archaeological layer, and competing historian debate live against respected primary or institutional sources (`World History Encyclopedia`, `National Geographic`, `Smithsonian`, peer-reviewed archaeology journals, museum archives, official inquiries).
- **Honest Historiography:** Distinguish established facts from active scholarly debate (*"Para sejarawan masih memperdebatkan..."*, *"Riset arkeologi 2024–2026 menunjukkan..."*). Never present a contested theory as absolute consensus.
- **Mandatory Live URL:** Every `SourceCard` entry in `TREATMENT.md` and script mirrors MUST carry `source` + `detail` + **live verified URL**.

---

## 2. Smart Hybrid Staging (`~70%` 2.5D Sinematik + `~30%` 3D PBR Hero) & Empathetic Tragedy Rules

- **Light Engineering / Archaeology Topics (Giza, Great Wall, Troy, Gunung Padang):** Pair expressive White-Glove Stickman host (`<PaperCutSprite3D />`) wearing period-appropriate wardrobe inside **rich 2.5D illustrated depth-parallax scenes (`~70%`)** with **1–2 bespoke 3D PBR Hero Cutaways/Maps (`~30%`)** for structural or stratigraphic revelations + forensic moves (`HubzInvestigationMoves.tsx`).
- **Sensitive & Tragic Topics (Pompeii, Titanic, Black Death, Hiroshima):**
  - Strictly factual, empathetic, neutral storytelling. Never glorify weapons/violence and never use graphic gore or shock clickbait.
  - Render **dignified 2.5D archival/monochrome depth-parallax illustrations** for human atmosphere and historical locations, paired with calm **3D PBR technical cutaways or map stages** (`deep-monochrome`, `volcanic-ash`, `abyss-ocean`) — zero playful cartoon tone.
- **Act 5 Finale:** Close with `<Stickman3D pose="lantern" showLantern />` (calm non-glaring 3D lantern mascot) inside the episode's golden-dusk stage.

---

## 3. Tone, Audio & Publishing Defaults

- **Voice (`scripts/gemini_tts_gen.py --pillar sejarah`):** Cinematic, dramatic short-documentary narration (`130-136 WPM`, `0.70s` hook breath, `1.05s` Hush Silence).
- **48 kHz Music Palette:** Tense low `cellos`/`contrabass`, `timpani`, `guitar_nylon` pluck, swelling `violins` on historical revelations.
- **Facebook Hook Rule (`scripts/fb_caption_gen.py --mode sejarah`):** Line 1 matches YouTube title verbatim (curiosity question or 2nd-person dilemma naming the concrete subject), `<=200` chars body, `0` episode labels, `0` hashtags, `0` URLs in body.
- **Clean Thumbnail (`scripts/make_thumbnails.py --pillar sejarah --clean`):** Cross-blend two caption-free 3D frames (`--bg` + `--bg2`) + expressive Stickman (`--actor`) + 2–3 massive bold words + optional 1 numeric `--stat-badge`.
