# Hubz Story (`v1.7.0`): Cross-Platform Social Benchmarks & Phase 6 Review (`SOCIAL_BENCHMARKS.md`)

> **Scope Boundary:** **Sections 1-4** apply to **Shorts `9:16` & Reels** (`islamic`, `sejarah`, `sains`). **Section 5** applies to **YouTube Long-Form `16:9`** (`--pillar longform`).

Data-driven publishing benchmarks and post-publish feedback loop for Hubz Story channels (configure your channel handles and daily publish slot in local `brand.config.json`).

---

## 1. Empirical Reference Patterns `[Shorts 9:16 & Reels]`

Key empirical patterns observed across YouTube Shorts, Instagram Reels, and Facebook Reels:

### Facebook Reels Patterns
- **Winning hook shapes:** Second-person concrete dilemma naming the exact subject (*"Kalau kamu ditinggal amanah seperti [tokoh], kamu akan diam atau melawan?"*) achieved `>20%` average percentage viewed and `>8%` completion rate, dramatically outperforming generic openers.
- **Failing patterns:** Generic textbook labels (*"Kisah..."*, *"Sejarah singkat..."*) and abstract reflective questions without a concrete subject consistently stall near `0%` discovery.

### Instagram Reels Patterns
- **Hook + interaction synergy:** High watch time alone (`70-87%`) still stalls in distribution when comments and saves are near zero. Breakout reach pairs a concrete visual hook (`<=90` chars uncut before `... more`) with an explicit **DM share** or effortless **A/B comment** cue.

### YouTube Shorts Patterns
- **Curiosity-question consistency:** Concrete `"Kenapa ...?"` / `"Bagaimana ...?"` titles carrying a real figure and zero duration filler reliably clear initial seeding.
- **Distribution killers:** Burst-uploading `2-4` videos within minutes, posting off-hours, and slow 4-second world-setup openers that lose viewers before the core tension lands.

---

## 2. Season 2 Cross-Platform Hook & Caption Rules `[Shorts 9:16 & Reels]`

1. **Exact YouTube = Facebook Line 1 Parity:** Line 1 of the Facebook caption MUST match the YouTube title verbatim.
2. **Approved Hook Shapes (0-3s Visual/VO + Line 1):**
   - **Curiosity Question naming concrete subject:** `"Kenapa [subjek/fenomena] ...?"`, `"Bagaimana [subjek] ...?"`, `"Apa yang Terjadi Jika [skenario konkret]?"`
   - **Second-Person Dilemma naming concrete subject:** `"Kalau kamu [situasi konkret], kamu akan [A] atau [B]?"`
   - **Hard Bans:** Never open with generic textbook labels (`"Sejarah Piramida"`, `"Penjelasan El Nino"`, `"Fakta Lubang Hitam"`) or abstract vague questions without a concrete entity.
3. **Short-First Captions (2026 Standard: Single Source of Truth):**
   - **Facebook Reels:** Line 1 exact YT title (zero boilerplate Line 2 series label) + **`1` concise grounded sentence (`<=200` chars body)** + `1` short comment question. `0` hashtags, `0` external URLs in body (YouTube link strictly in **Pinned Comment**).
   - **Instagram Reels:** `80-200` chars body (Line 1 `<=90` chars uncut before `... more`) + **DM Share CTA** (*"Kirim ke temanmu yang..."*) + `3-5` lowercase niche hashtags below the fold.

---

## 3. Gate 2 Pre-Publish Checklist `[Shorts 9:16 & Reels]`

1. **Title Parity:** Exact match between YouTube title (`<=45` chars ideal, `58` max, `100/100` `yt_title_lint.py`) and Facebook caption line 1.
2. **0-3s Visual-Title Match:** Frame 0 and first 3 seconds immediately depict the tension/question from line 1 (no slow setup).
3. **Clean Thumbnail (2-3 Words):** Gold `#FFD700` / Deep Navy `#1A1A2E`, `make_thumbnails.py --clean` (`0` episode/source pill clutter, `0` word overlap with YT title, legible at feed size).
4. **Caption Linters Pass:** `scripts/qc_pixel_scan.py --metadata` (including `Pinned_Comment_blockquote`), `scripts/tiktok_lint.py`, and `scripts/fb_caption_gen.py --check --mode season2` all pass with `0` errors.
5. **Link & Schedule Discipline:** `0` external URLs in FB/IG caption body (YT link in Pinned Comment), scheduled strictly for **`19.00 WIB` (`1` video/day)**, format Reels/Shorts.

---

## 4. Phase 6: Post-Publish Review Loop (`48h` & `7d`) `[Shorts 9:16 & Reels]`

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

---

## 5. YouTube Long-Form `16:9` Benchmarks & Phase 6 Review (`48h` & `7d`) `[Long-Form 16:9 Only]`

### Gate 2 Pre-Publish Checklist (`11-13` min `16:9`, v2.0 standard)
1. **Title Rotation (`38-58` chars):** Lint via `scripts/yt_title_lint.py` (`>=98/100`), confirm front-loaded concrete subject and no consecutive repeated title stem or archetype.
2. **3-Bet Hubz Signature Thumbnails (`1280x720`):** Prepare 3 visually distinct Bets for YouTube Test & Compare (`0` or `2-3` bold words `<=18` chars, `0` title word overlap, max `3` focal elements, `>=2` bright/vibrant Bets on daytime topics, `0` flat smiles, verified at `160x90 px` Palm Test).
3. **Description & Comment Magnet:** Whisper-synced `8`-chapter `DAFTAR ISI` (`3-5` words/chapter) starting at `00:00`, `3` clean lowercase hashtags (zero `REFERENSI DATA:` block or boilerplate disclaimer paragraph; sources stay in `ProofClipCard` and Obsidian YAML `sources:`), and `> ` Pinned Comment (`<= 260` chars) mirroring the video's core debate (never starting with raw references).

### Phase 6 Review Metrics & Action Triggers (`48h` & `7d`)
Log YouTube Studio findings in `projects/longform/<ep-slug>/publishing/post_publish_review.md`: `impressions`, `CTR (%)`, `Test & Compare Watch Time Share (%)`, `30s retention (%)`, `Average View Duration (AVD)`, `APV (%)`, and `comments`.

When diagnosing retention drops from a YouTube Studio Audience Retention CSV export, run:
```powershell
python .agents/skills/hubz-story-skill/scripts/yt_retention_audit.py retention.csv --duration <seconds> --transcript out/subtitles_id.srt
```
This pinpoints `HOOK LEAK` (first 30s), `CLIFFS` (exact spoken lines from `.srt` where viewers left), and `SLIDE` (mid-video pacing bleed).

| Observation (`48h` / `7d`) | Diagnosis | Mandatory Next-Episode Fix |
|---|---|---|
| `CTR < 4%` on `>=500` impressions | **PACKAGING / THUMBNAIL WEAK** | Swap to the Test & Compare winner or test a brighter Bet from another Hubz Signature archetype; tighten title contrast before changing script length. |
| `30s retention < 60%` | **COLD-OPEN FRICTION** | Shorten the cold-open turn to `15-25s` and match frame 0 directly to the thumbnail promise so viewers get instant confirmation. |
| Sharp mid-video drop (min `4-10`) | **PACING / VISUAL FATIGUE** | Audit static holds (`>8-10s`), add literal action cutaways, and bring the `Wanita:` skeptical objection + `ProofClipCard` earlier. |
| `AVD >= 6 min` (`APV >= 38%`) with `0` or low comments | **LATE / POLITE CTA GAP** | Add a sharp **Mid-Video Comment Trigger at min `2:30-4:30`** (while `45-55%` of viewers remain) plus replace polite survey CTAs with high-friction personal confession/debate prompts mirrored in Pinned Comment. |
| `0%` Browse traffic + Suggested beside unrelated genres | **PACKAGING / AUDIENCE MISMATCH** | Verify thumbnail topical relevance at `160x90 px`, launch 3-Bet Test & Compare immediately, align first 2 description lines to top YouTube Search query, and stop mixing unrelated long-form niches on consecutive uploads. |

### Empirical Long-Form Baseline Log (Hubz Story Channel, `2026-12-09`)
- **`LF-01` (`icPxFjFbxSY`, Stop Minum Manis, `12:10`):** `808` views, `6.4k` impr, **`2.8%` CTR**, `69.9%` 0:30 retention, **`38.9%` APV (`4:44`)**, **`80.9%` Browse features**, `6` likes (`100%`), `0` organic comments. Takeaway: content & frame-0 warteg match work (`Browse 80.9%`), but dark split `HARI 1`/`HARI 365` thumbnail capped CTR at `2.8%` and final-10s CTA missed `~78%` of viewers.
- **`LF-02` (`LJ_yOW3yeT0`, Jalan Kaki 30 Menit, `12:46`):** `29` views, `928` impr, **`1.7%` CTR** (initial `0.8%` on off-topic `OJOL PENSIUN?!`), **`19%` APV (`2:32`)**, `0%` Browse (`55.2%` Suggested beside horror videos, `20.7%` Search led `75%` by `"manfaat jalan kaki 30 menit setiap hari"`), `0` likes, `0` organic comments. Takeaway: off-topic launch thumbnail poisoned initial audience seeding, and 45s ojol cold-open before naming walking caused severe 0-30s Hook Leak.
- **`Kompilasi 20 Kisah Nabi` (`yCB-1yiRLwQ`, `29:54`):** `190` views, `3.3k` impr, **`2.1%` CTR**, `67.0%` 0:30 retention, `8:03` AVD (`26%` APV), `3` likes (`100%`), `0` organic comments. Takeaway: strong narration hold (`8:03` AVD), but unreadable small feed text capped CTR at `2.1%` and mixed religious/health niches split channel signals.
