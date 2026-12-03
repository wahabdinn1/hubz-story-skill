# Topic Profile: Islamic History & Prophets (`--pillar islamic`)

Load this profile whenever producing stories of the Prophets (*Kisah Nabi*), Sirah, or classical Islamic heritage.

---

## 1. Strict Dalil Verification (Zero Fabrication, Zero Isra'iliyyat)

- **Authoritative Sources Only:** Verify every verse (`QS. <Surah>: <Ayat>`) and Hadith (`HR. Bukhari`, `HR. Muslim`, etc. — strictly *shahih* or *hasan* graded) live before Gate 1. Never invent verse numbers, fabricated tales, or weak *isra'iliyyat* details.
- **On-Screen Citation (`<DalilCard />`):** Anchor exact `QS.` / `HR.` references cleanly on screen (`#FFD700` / `#1A1A2E`, `>=28px`) so spoken narration stays fluid and heartfelt without reading citation brackets aloud.
- **Spelling Hygiene (Zero Phonetic Leaks):** Write standard Indonesian spelling in `script.txt`, `word_pop.json`, and `metadata.md` (`Allah`, `Rasulullah`, `salat`, `saleh`, `Al-Qur'an`) — never phonetic spellings (`Awloh`, `Rosululloh`, `sholat`, `sholeh`, `Al-Kuran`). Verified automatically by `scripts/asr_check.py` and `scripts/qc_pixel_scan.py`.

---

## 2. Strict Visual Adab Rules (Non-Negotiable)

- **Zero Prophet Face or Body Depiction:** NEVER draw, render, or silhouette the face, eyes, hands, or Stickman avatar of any Prophet or Angel.
- **Approved Visual Storytelling for Prophets (Smart Hybrid `~75%` 2.5D Depth + `~25%` 3D Hero):**
  - Sweeping **2.5D cinematic illustrated depth-parallax landscapes** (`gflow_batch_gen.py` + `depth_map_gen.py`) and **3D PBR Hero architectural/geographic spaces** (desert canyons, stone courtyards, moonlit valleys, open sea, wooden ark, ancient masjid, glowing lantern light shafts).
  - Warm golden radiant light beam, footprints on sand, staff/scroll/lantern symbolism, or **dignified distant back-view robe silhouette** only for non-Prophet companions/crowds when narratively required.
- **Mascot Separation:** The White-Glove Stickman / 3D Hubz Mascot v2 (`<Stickman3D pose="lantern" showLantern />`) may appear ONLY as the **modern storyteller/host** framing the reflection in Act 5 — NEVER cast as a Prophet or historical religious figure.

---

## 3. Tone, Audio & Publishing Defaults

- **Voice (`scripts/gemini_tts_gen.py --pillar islamic`):** Warm, reverent, dignified Indonesian documentary storytelling (`130-136 WPM`, `0.70s` hook breath, `1.05s` Hush Silence before the spiritual climax or miracle).
- **48 kHz Music Palette:** Warm `cellos`, `harp`, `guitar_nylon` / gentle `frame_drum`, soft `flute`, swelling `violins` on mercy/relief moments (zero harsh electronic synth drops).
- **Facebook Hook Rule (`scripts/fb_caption_gen.py --mode islamic`):** Line 1 MUST match the YouTube title verbatim AND explicitly name the Prophet or Islamic historical figure in a curiosity question or second-person dilemma (never generic `"Kisah Nabi..."`).
- **Clean Thumbnail (`scripts/make_thumbnails.py --pillar islamic --clean`):** Golden lantern glow (`#FFD700` / `#1A1A2E`), atmospheric 3D desert/night backdrop, 2–3 high-curiosity words with zero title overlap.
