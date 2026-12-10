# Topic Profile: World History & Archival Tragedies (`--pillar sejarah`)

Load this profile whenever producing World History, archaeology, engineering heritage, or historical tragedy episodes (e.g., Great Pyramid of Giza, Pompeii, Titanic, Troy, Great Wall, Black Death, Berlin Wall, Hiroshima).

---

## 1. Primary Source Verification (`<SourceCard />` + Live URL)

- **Authoritative Sources Only:** Verify every historical date, measurement, archaeological layer, and competing historian debate live against respected primary or institutional sources (`World History Encyclopedia`, `National Geographic`, `Smithsonian`, peer-reviewed archaeology journals, museum archives, official inquiries).
- **Honest Historiography:** Distinguish established facts from active scholarly debate (*"Para sejarawan masih memperdebatkan..."*, *"Riset arkeologi 2024-2026 menunjukkan..."*). Never present a contested theory as absolute consensus.
- **Mandatory Live URL:** Every `SourceCard` entry in `TREATMENT.md` and script mirrors MUST carry `source` + `detail` + **live verified URL**.

---

## 2. Visual Modes (`Full-3D Parable` Default vs `Smart Hybrid` Archival Tragedies)

- **Character-Driven History / Archaeology Parables (Default, e.g. Gunung Padang, Giza, Troy, Great Wall):** Use **100% Full-3D Parable Mode (`0` `gflow` credits)** with `assets/HubzCharacter3D.tsx` (pure-black 3D Bezier limbs + choreographed `dt` acting + 30fps `scripts/extract_lipsync.py` lip-sync gated by `talkRanges`), `assets/HubzCaptionID.tsx` (Indonesian DP semantic 2-4 word phrases + automatic numerals `2026`, `27.000`, `3,57`, `14`), bespoke 3D stages & physical setpieces (archive desks, slamming stamps, outdoor map tables; never flat dark-void phones), and golden-dawn bookend callback.
- **Sensitive & Tragic Topics (Pompeii, Titanic, Black Death, Hiroshima):**
  - Strictly factual, empathetic, dignified storytelling. Never glorify weapons/violence and never use graphic gore, comedy, goofy gags, or smiling poses.
  - **Still Use Full-3D Narrative Drama (Never Dry Fact Reports):** Keep the exact same character-driven 6-act storytelling rhythm as `S2-09` (named historical/human perspective with quiet dialogue & `HubzCharacter3D` restrained expressions, `"Jadi begini."` bridge, 3D PBR technical cutaway woven into the character's turning point, resonant quiet bookend) inside dignified **`deep-monochrome` / `abyss-ocean` / `sepia-dusk`** 3D PBR palettes.

---

## 3. Tone, Audio & Publishing Defaults

- **Voice (`scripts/gemini_tts_gen.py --pillar sejarah`):** Cinematic, dramatic short-documentary narration (`130-136 WPM`, `0.70s` hook breath, `1.05s` Hush Silence).
- **48 kHz Music Palette:** Tense low `cellos`/`contrabass`, `timpani`, `guitar_nylon` pluck, swelling `violins` on historical revelations.
- **YouTube Shorts & Publishing Defaults:** Category **`People & Blogs`**, compact description `150-300` chars, `6-8` clean lowercase backend tags, casual first/pinned comment (`<=200`c, zero textbook lecture), and `fb_caption_gen.py --mode sejarah` (`0` hashtags/URLs in FB body).
- **Clean Thumbnail:** For Full-3D Parable episodes, render a clean subtitle-free 3D crisis/conflict frame (`--props='{"hideCaptions":true}'` -> `thumbnail-9x16.png` + focused `16:9` crop). For Smart Hybrid archival episodes, use `scripts/make_thumbnails.py --pillar sejarah --clean`.
