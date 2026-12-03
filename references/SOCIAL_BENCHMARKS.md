# Hubz Story: Cross-Platform Social Benchmarks & Phase 6 Review (`SOCIAL_BENCHMARKS.md`)

Data-driven publishing benchmarks and post-publish feedback loop for short-form storytelling channels (configure your channel handles and daily publish slot in local `brand.config.json`).

---

## 1. Empirical Reference Patterns (Real Short-Form Channel Audits)

Key empirical patterns observed across YouTube Shorts, Instagram Reels, and Facebook Reels:

### Facebook Reels Patterns
- **Winning hook shapes:** Second-person concrete dilemma naming the exact subject (*"Kalau kamu ditinggal amanah seperti [tokoh], kamu akan diam atau melawan?"*) achieved `>20%` average percentage viewed and `>8%` completion rate, dramatically outperforming generic openers.
- **Failing patterns:** Generic textbook labels (*"Kisah..."*, *"Sejarah singkat..."*) and abstract reflective questions without a concrete subject consistently stall near `0%` discovery.

### Instagram Reels Patterns
- **Hook + interaction synergy:** High watch time alone (`70–87%`) still stalls in distribution when comments and saves are near zero. Breakout reach pairs a concrete visual hook (`<=90` chars uncut before `... more`) with an explicit **DM share** or effortless **A/B comment** cue.

### YouTube Shorts Patterns
- **Curiosity-question consistency:** Concrete `"Kenapa ...?"` / `"Bagaimana ...?"` titles carrying a real figure and zero duration filler reliably clear initial seeding.
- **Distribution killers:** Burst-uploading `2–4` videos within minutes, posting off-hours, and slow 4-second world-setup openers that lose viewers before the core tension lands.

---

## 2. Season 2 Cross-Platform Hook & Caption Rules

1. **Exact YouTube = Facebook Line 1 Parity:** Line 1 of the Facebook caption MUST match the YouTube title verbatim.
2. **Approved Hook Shapes (0-3s Visual/VO + Line 1):**
   - **Curiosity Question naming concrete subject:** `"Kenapa [subjek/fenomena] ...?"`, `"Bagaimana [subjek] ...?"`, `"Apa yang Terjadi Jika [skenario konkret]?"`
   - **Second-Person Dilemma naming concrete subject:** `"Kalau kamu [situasi konkret], kamu akan [A] atau [B]?"`
   - **Hard Bans:** Never open with generic textbook labels (`"Sejarah Piramida"`, `"Penjelasan El Nino"`, `"Fakta Lubang Hitam"`) or abstract vague questions without a concrete entity.
3. **Short-First Captions (2026 Standard — Single Source of Truth):**
   - **Facebook Reels:** Line 1 exact YT title (zero boilerplate Line 2 series label) + **`1` concise grounded sentence (`<=200` chars body)** + `1` short comment question. `0` hashtags, `0` external URLs in body (YouTube link strictly in **Pinned Comment**).
   - **Instagram Reels:** `80-200` chars body (Line 1 `<=90` chars uncut before `... more`) + **DM Share CTA** (*"Kirim ke temanmu yang..."*) + `3-5` lowercase niche hashtags below the fold.

---

## 3. Gate 2 Pre-Publish Checklist (Cross-Platform)

1. **Title Parity:** Exact match between YouTube title (`<=45` chars ideal, `58` max, `100/100` `yt_title_lint.py`) and Facebook caption line 1.
2. **0-3s Visual-Title Match:** Frame 0 and first 3 seconds immediately depict the tension/question from line 1 (no slow setup).
3. **Clean Thumbnail (2-3 Words):** Gold `#FFD700` / Deep Navy `#1A1A2E`, `make_thumbnails.py --clean` (`0` episode/source pill clutter, `0` word overlap with YT title, legible at feed size).
4. **Caption Linters Pass:** `scripts/qc_pixel_scan.py --metadata` (including `Pinned_Comment_blockquote`), `scripts/tiktok_lint.py`, and `scripts/fb_caption_gen.py --check --mode season2` all pass with `0` errors.
5. **Link & Schedule Discipline:** `0` external URLs in FB/IG caption body (YT link in Pinned Comment), scheduled strictly for **`19.00 WIB` (`1` video/day)**, format Reels/Shorts.

---

## 4. Phase 6: Post-Publish Review Loop (`48h` & `7d`)

Review every published Season 2 episode at **48 hours** and **7 days** (via `local-social-publisher` API sync + YouTube Studio / Meta API) and log findings in `projects/season-<N>/<ep>/publishing/post_publish_review.md`:

- **Facebook Pages API fields:** `views`, `unique_viewers`, `engagements`, `video_average_percentage_viewed`, `video_completion_rate`, `video_average_watch_time`.
- **Instagram Graph API fields:** `views`, `reach`, `ig_reels_avg_watch_time`, `likes`, `comments`, `saved`, `shares`.
- **YouTube Studio / Analytics fields:** `views`, `Viewed vs Swiped Away (%)`, `Average Percentage Viewed (%)`, `likes` (like rate), `comments`.

### Action Triggers

| Observation (`48h` / `7d`) | Diagnosis | Mandatory Next-Episode Fix |
|---|---|---|
| FB `avg_viewed >= 20%` & `completion >= 8%` (`views >= 50`) | **FB PASS** | Keep opening hook mechanic in rotation. |
| FB `avg_viewed < 7%` OR YT `Viewed vs Swiped Away < 65%` | **0-3s HOOK FAILURE** | Record failed opener; rewrite 0-3s visual + first clause on next episode before changing visual engine. Never repeat the same failed opener shape consecutively. |
| YT `Viewed >= 70%` but `APV < 60%` | **MID-PACING DROP** | Tighten Act 2-3 transitions and visual reveals at the drop timestamp. |
| IG high watch time (`>40%`) but `0` comments & `<2` saves | **INTERACTION GAP** | Make the ending & IG caption question an effortless 1-word or A/B choice + explicit save cue. |
| High percentages on `<20` views | **SMALL-SAMPLE OUTLIER** | Do not treat as a benchmark; audit upload time (`19.00 WIB`?) and title/cover clickability. |
