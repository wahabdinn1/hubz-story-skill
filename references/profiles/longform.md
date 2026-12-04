# Topic Profile: Long-Form 16:9 YouTube Documentary (`--pillar longform`)

Load this profile whenever planning, scripting, producing, or publishing horizontal `16:9` (`1920x1080 @ 30 fps`) long-form storytelling videos (`10-13` min, mid-roll eligible) under `projects/longform/<ep-slug>/` (e.g., `lf-01-berhenti-minum-manis`, `lf-02-jalan-kaki-30-menit`).

---

## 1. Script, Blueprint & Obsidian Mirror (Gate 1)

- **Length & Pacing:** `1,400-1,900` spoken words across `7-8` narrative chapters (`10-13` min @ `135-145 WPM`), Bahasa Indonesia lisan baku-natural, `0` em/en dashes, `0` raw digits in `script.txt` (spell numbers out cleanly for TTS pronunciation), and a circular opening-to-closing narrative arc ending with a concrete Binary A/B CTA.
- **Gate 1 Deliverable (`PRODUCTION_BLUEPRINT.md`):** Save `projects/longform/<ep-slug>/PRODUCTION_BLUEPRINT.md` with YAML frontmatter (`title`, `format: "longform-16x9"`, `duration_target`, `pillar`, `voice_preset`, `status`, `sources` with live URLs) plus:
  1. Packaging & CTR strategy (main YouTube title `<=48-55` chars, clean `16:9` thumbnail concept with `2-3` non-overlapping words, and estimated chapter timestamps).
  2. Visual, motion-graphics, `ProofClipCard`, and audio/cast blueprint.
  3. Zero-credit `gflow-cli` asset plan (listing reused base poses + newly generated sprite sheets, clean parallax backdrops, story cutaways, and thumbnail hero art).
- **Obsidian Mirror:** Mirror the complete blueprint and chaptered script to `Hubz/Ngonten/Script/Longform/<ep-slug>.md` alongside `projects/longform/<ep-slug>/script.txt`.
- **STOP AT GATE 1:** Wait for explicit user approval of verified sources, blueprint, script, and asset plan before generating VO, screenshots, or artwork.

---

## 2. Primary-Source Verification & `ProofClipCard`

- **Authoritative Sources Only:** Verify every statistic, survey, meta-analysis, and guideline live against primary institutions (`kemkes.go.id`, `who.int`, `nature.com`, `pubmed.ncbi.nlm.nih.gov`, `hsph.harvard.edu`, `idf.org`, peer-reviewed journals). Include an honest medical or scientific nuance section where claims have real-world limits.
- **Real Webpage Screenshots (`chrome.exe --headless=new`):** Capture authentic institutional pages (`3-5` proof cards per episode) using Chrome with a fresh temporary profile (avoid `chrome-headless-shell --virtual-time-budget` timeouts):
  ```powershell
  chrome.exe --headless=new --disable-gpu --no-sandbox --hide-scrollbars `
    --user-data-dir=<temp_profile> --window-size=1280,1400 `
    --screenshot=<raw.png> <verified_url>
  ```
  Crop cleanly to the readable headline/statistic box (`1280x840`), verify visually via `read_file`, and display via `ProofClipCard` with animated yellow highlighter sweeps (`HighlightRect` percentages) aligned to the exact stat cited in VO.

---

## 3. Hybrid 16:9 Visual Architecture & Fast Local Render

- **Hybrid Composition (`1920x1080 @ 30 fps`):** Combine four complementary visual layers across chapters so the frame stays dynamic without monotony:
  1. **Stickman Acting (`StickmanActor.tsx`):** Sliced transparent character sprites (`gflow-cli` `0` credits + `slice_and_key_sprites.py`) with procedural idle/energetic/hop/shake/slump motion and grounded floor shadows over clean `16:9` parallax backdrops. Reuse base Hubz poses across episodes and generate 1 topic-specific 4-pose action sheet (plus secondary cast sprites such as `wanita_*` when using duet dialogue). Strip any episode-specific hardcoded bubble effects (like LF-01 `fx="tease"`) when copying `StickmanActor.tsx` to a new episode.
  2. **Per-Beat Full-Screen Motion Graphics:** Custom animated counters, comparison curves, savings calculators, and cumulative distance/progress maps broken into `1-2` line sub-views synced to `activeLine` (resetting `localFrame` on each sub-view entry so animations fire fresh). Never freeze one static dashboard across `3+` lines (`20-50s`).
  3. **Literal Story Cutaways & `ProofClipCard`:** Generate `10-15` bespoke `0`-credit `16:9` cutaways depicting the exact actions and props named in narration (instead of repeating generic backdrops), interleave them between long data blocks, and pair institutional citations with real webpage `ProofClipCard` clippings (zero em dashes in footer captions).
  4. **Word-Level Triggers & `JourneyHUD.tsx`:** Trigger `FloatingCalloutBadge` (`triggerWord`), highlights, and beat reveals at the exact keyword timestamp from `word_pop.json` rather than only at line start. Keep top chapter pill, milestone bar, and karaoke subtitles clear of center visuals.
- **Anti-Boredom Pacing Rule (`max 8-10s per visual state`):** Every narrative line or `1-2` line beat must trigger a distinct sub-view, literal cutaway, camera punch-in, or character pose shift. Never hold one static frame across `20+` seconds.
- **Fast Local Remotion Render (CPU / Intel GPU):**
  - Strictly avoid CSS `filter: drop-shadow` on animated sprites and full-screen `<svg><pattern>` grids (both cause heavy software rasterization slowdowns).
  - Run `16:9` stills calibration across every distinct chapter, motion graphic, and `ProofClipCard` before full render.
  - Render silent video using cached `chrome-headless-shell.exe` with `--concurrency=10 --image-format=jpeg --jpeg-quality=92 --muted --gl=angle`, then mux 48 kHz mastered audio via `scripts/master_mux.py`.

---

## 4. Long-Form Audio, Duet Cast & Chunked Alignment

- **VO Engine (`gemini-3.8-flash-tts` via `v1beta/interactions`):**
  - Solo host: `--pillar longform --preset hubz-id-male` (`id-id-assistant-1`).
  - Dialogue episodes (`Host:` and `Wanita:` prefixes in `script.txt`): `--pillar longform --preset hubz-id-duet` (`Host:` = `id-id-assistant-1`, `Wanita:` = `id-id-storyteller-1`), synthesized per-turn via single-speaker Interactions API calls so extended `id-id-*` voices never fall back to prebuilt voices and speaker timbre stays 100% locked.
  - Target pace: **`135-145 WPM`** (tunable via `speech_metadata.style`, `<short pause>`/`<long pause>`, or `--atempo`).
  - **Scene-Adaptive Delivery (`speech_metadata.style` per scene):** Keep the locked voice IDs (`#1` and `#5`), but vary `speech_metadata.style` per chunk mood (`hook` slightly brisk/engaging, `data` crisp documentary emphasis, `tease_f`/`amazed_f`/`park_f` expressive conversational dialogue, `sleep`/`closing` softer/slower) so vocal energy matches the visual mood.
  - **Free-Tier Quota Guard:** `gemini-3.8-flash-tts` free tier allows `10 requests/day per key` (`40/day` across 4 keys). Always cache every speaker-pure chunk to `audio/duet_chunks/` so reruns resume cleanly; when fine-tuning mood tempo on already-cached `3.8` chunks, apply pitch-preserving `atempo` (`0.95x` sleep/closing, `1.03-1.04x` energetic beats) without burning quota.
- **Speaker-Pure Chapter Chunks & Local Alignment:** For `1,400+` word scripts, split into speaker-pure chapter-aligned chunks (`<=10` lines per chunk, isolating single dialogue turns), run per-chunk RMS loudness matching + active speech boundary trimming (zero dead silence tails), and run chunk-local Whisper `large-v3-turbo` alignment so timestamps never drift across 12+ minutes. Export `audio/narration.mp3`, `remotion/src/word_pop.json`, `remotion/src/beats.json`, and `out/subtitles_id.srt`.
- **48 kHz Score, Foley & Master:** Build a warm acoustic/documentary real-instrument bed via `scripts/audio_engine/` sitting around `-26 dB` under VO (plus subtle scene foley at intro/transitions/outro, respecting the Audio Warmth Guard), then master via `scripts/master_mux.py` (`48 kHz` stereo AAC `256k`, `-14.0 LUFS`, True Peak `<= -1.0 dBTP`).

---

## 5. Gate 2 Publishing & QA

- Pass `scripts/qc_pixel_scan.py --video <mp4>`, confirm zero unintended dead silence (`ffmpeg -af silencedetect=noise=-45dB:d=2.5` -> `ZERO_SILENCE_IN_FINAL_MP4`), and inspect a 12-panel contact sheet covering every chapter and literal scene (`scripts/contact_sheet.py`).
- Verify programmatically before publish: exact YouTube title character count, arithmetic consistency across all script numbers (daily/monthly/yearly totals), and `0` em/en dashes across script, metadata, and on-screen card captions.
- Follow [`references/PUBLISHING.md`](../PUBLISHING.md) **Section 5 (YouTube Long-Form 16:9 Publishing Standard)** for title linting (`yt_title_lint.py`), Whisper-synced `DAFTAR ISI (CHAPTERS)`, full `REFERENSI DATA`, educational/medical disclaimer, clean `16:9` thumbnail (`1280x720`), and `> ` blockquote Pinned Comment. Sync final duration, timestamps, and status (`Gate 2 Review` -> `Siap Upload`) to the Obsidian mirror.
