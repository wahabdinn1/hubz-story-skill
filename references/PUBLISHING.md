# Hubz Story (`v1.7.0`): Multi-Platform Publishing Guide (`PUBLISHING.md`)

Gate 2 social metadata, Keyword Mapping Table, color-coded dual thumbnails, linters, and Season 2 Obsidian Content Tracker protocol. Wait for explicit user approval at Gate 2 before writing `publishing/metadata.md`, rendering thumbnails, or marking Obsidian `Siap Upload`.

---

## 1. Publish Cadence & Live Keyword Mapping (`search_web` Per Platform)

- **Strict Publish Rhythm:** Publish exactly **`1` video/day at `19.00 WIB`** across YouTube Shorts, Instagram Reels, Facebook Reels, and TikTok. Never burst `2-4` uploads on the same day or publish off-hours.
- Run at least **4 live Indonesian web searches** (1 per platform intent; optionally supplemented by the `last30days` skill to surface trending phrasing and real audience objections for the Pinned Comment) before drafting metadata. Never copy-paste a single keyword list across all four platforms:
  1. **YouTube Shorts (Evergreen / Search Intent):** Search concrete Indonesian queries (e.g. `bagaimana piramida giza dibangun tanpa mesin`, `kenapa el nino 2026 indonesia bmkg`). Extract **3 concrete search queries** for description lines 1-2 + `12-14` specific lowercase backend tags.
  2. **TikTok (Colloquial / Problem-Led Search):** Search `site:tiktok.com <topik>` or `<topik> penjelasan singkat tiktok`. Extract **1 primary long-tail keyword** (mirror verbatim in `script.txt`, on-screen text, and first `80` chars of caption for **Triple Mention**) + **1 secondary query** for Pinned Comment + `3-5` active niche tags.
  3. **Instagram Reels (Explore / Save-Share Discovery):** Search `site:instagram.com <topik> reels` or popular Indonesian history/science tags. Extract **1 concrete visual/curiosity hook (`<=90` chars before `... more`)** + `3-5` topical tags (`#sejarahdunia` or `#sainspopuler`, `#faktamenarik`, topic-specific tag).
  4. **Facebook Page & Reels (Conversation / Dilemma):** Formulate **1 concrete curiosity question or second-person dilemma naming the exact subject** (`0` hashtags, `0` external URLs in caption body).
- **Mandatory Keyword Mapping Table (`publishing/metadata.md` Section `## 2`):**
  Always render an explicit mapping table:
  `Platform | Researched Query | Intent | Exact Placement (Title / First 80c / On-Screen / Pinned Comment / Tags)`

---

## 2. Four Platform Kits (2026 Short-Form Caption Standard + 4-Step Humanizer)

**Cross-Platform 2026 Rules (distilled from `vyralcontent` + `rediumvex` + local linters):**
- **Native, never copy-pasted:** Every platform MUST use a **different caption formula** tuned to its #1 2026 distribution signal (`DM Shares > Saves > Stance Comments > Watch Time > Likes`).
- **Short & Spoiler-Free:** Never write a long summary that spoils the video before the viewer finishes watching. Stick strictly to each platform's character sweet-spot below.
- **Anti-Engagement-Bait & One Ask:** Strictly **ONE clear CTA per caption**. Never use `"like if you agree"`, `"follow for part 2"`, `"comment YES"`, or `"tag 3 friends"`. Ask for a specific DM share (*"Kirim ke temanmu yang..."*) or a real opinion/stance (*"Lebih ngeri A atau B?"*). On Islamic/parable episodes, a **ritual ask** (name one person + one small action, e.g. *"Sebut namanya dan kirim Al-Fatihah"*) counts as the one ask and consistently out-comments generic stance questions.
- **Zero Episode Boilerplate:** Never add episode-number labels (`Sains Populer · Ep 02`) to captions or clean thumbnails: cold feed viewers lack prior episode context.

1. **YouTube Shorts (Hubz Shorts Mode · Formula: SEO Search Hook + Stance CTA · Linter: `scripts/yt_title_lint.py`):**
   - Pick a punchy **3-word thumbnail headline** with **zero word overlap** with the YouTube title.
   - **Curiosity-Gap & Conflict Title (`<=40-45` chars ideal so both mobile & desktop stay unclipped, max `58` chars):** Lead with a **concrete figure, real-time crisis, contrarian exception, binary contrast, or daily conflict** naming the exact subject (`Voyager 1 Bisu 14 Nov: Misi 49 Tahun Tamat?`, `1 Kota Eropa Ini Lolos Wabah Hitam 44 Tahun!`, `Mimpi Buruk Jam 2 Pagi: Pertanda Sial?`, or the **Binary Contrast + Number** formula `[Dua subjek bersebelahan]: satu A, satu B [angka]`, kept `<=58` chars so both contrast sides survive mobile truncation) rather than defaulting to textbook stems (`"Bagaimana..."`, `"Apa yang Terjadi Jika..."`, `"Kenapa..."` only when it genuinely beats a sharper hook). **Hard ban on duration or format-filler titles** (`"2 Menit"`, `"30 Menit"`, `"Full"`, `"Kompilasi Lengkap"`, `"Urutan Kronologis"`). Run `python .agents/skills/hubz-story-skill/scripts/yt_title_lint.py --title "..." --thumb "<3_WORDS>"` (target **`100/100`**).
   - **Parser-Safe Title Block (`local-social-publisher`):** Write the 3 YouTube title options as **3 bare lines inside ONE ` ```text ` code block** under a heading containing `Judul` (zero `[PILIHAN A]` prefixes or separate code blocks):
     ```text
     <judul 1>
     <judul 2>
     <judul 3>
     ```
   - **Compact SEO Description (`150-300` chars), Category `People & Blogs`, & Clean Backend Tags (`6-8` tags, `<= 200` chars ideal, `<= 480` hard max):** Put the YouTube description inside `### YouTube Shorts (Deskripsi ...)`: strictly **`150-300` chars** (`1-2` crisp hook/turn sentences front-loading the subject inside the first `100` chars + `1` short stance question + `3-5` all-lowercase hashtags including `#shorts`; never bloat Shorts descriptions into `700+` char multi-bullet fact walls or `Sumber:`/disclaimer blocks since facts stay on-screen and in Obsidian). Set YouTube Category to **`People & Blogs`** for storytelling Shorts (broader story feed distribution than `Education`). Immediately follow with the exact bold label and single inline backtick line (NEVER an H4 `#### Backend Tags` fenced block):
     ```markdown
     **Tags backend YouTube Studio (`6-8` tag bersih, semua lowercase, total `<= 480` karakter):**
     `tag1, tag2, tag3, ...`
     ```
     Zero chapter timelines (`00:00`), zero boilerplate series labels; `6-8` concise all-lowercase niche tags ordered most-important first and strictly obeying `sum(len(t)) + 2 * (count - 1) <= 480` (matching YouTube's 500-char API cap); zero `#fyp`/`#viral`/`#reels`.
   - **Playlist & Related Video Funnel:** Assign to `Sejarah Dunia` or `Sains Populer`. When a related Hubz Long-Form `16:9` episode exists, attach it via YouTube Studio's **Related Video** link on the Short to funnel Shorts viewers directly into long-form watch sessions.
2. **Instagram Reels (`ig-caption` Short-First Mode · Formula: Curiosity Gap + DM Share CTA):**
   - **Sweet-spot length: `80-200` chars body** (ideal `138-150` chars). Line 1 MUST be **`<=90` chars** so it lands uncut before `... more` with the main keyword inside the visible window.
   - **Optimize for DM Shares (#1 IG Reels signal):** Pair the 1-line hook with ONE specific send prompt (*"Kirim ke temanmu yang sering..."*) + `3-5` all-lowercase niche hashtags below the fold, `0` links, `0` emoji spam.
   - Lint via `python .agents/skills/hubz-story-skill/scripts/ig_caption_lint.py <ig.txt> --keywords "<k1,k2,k3,k4>"`.
3. **Facebook Page / Reels (`SOCIAL_BENCHMARKS.md` + `scripts/fb_caption_gen.py` · Formula: Curiosity Question + Short Punch):**
   - **Line 1 MUST match the chosen YouTube title verbatim.** **NEVER pass `--series-label`** (no `Sains Populer · Ep 02` on Line 2).
   - **Ultra-short body (`<=200` chars total, 3 crisp lines):** Line 1 exact YT title -> `1` punchy factual sentence (zero spoilers) -> `1` short binary stance question. Never promise a future *"Besok 19.00 WIB..."* episode unless already scheduled.
   - **`0` hashtags** and **`0` external URLs** in Facebook caption body; place the YouTube link strictly in the **Pinned Comment**.
   - Validate via `python .agents/skills/hubz-story-skill/scripts/fb_caption_gen.py --check <file> --yt-title "<Exact YT Title>" --mode season2`.
4. **TikTok (`scripts/tiktok_lint.py` · Formula: Myth Buster / Watch-Time Hook):**
   - Single compact field: **`<=110` chars readable body** (hook + primary TikTok keyword inside first `80` chars, **Triple Mention** mirrored in `script.txt` & on-screen text) + **`3-5` all-lowercase niche hashtags** = **`<=250` chars TOTAL** (hard fail `>280`, zero `#fyp`/`#viral`/`#foryou`/`#shorts`/`#reels`).
   - Place the stance discussion question + secondary query in the **Pinned comment (TikTok SEO)**.
   - Truthful REACH config: Cover `9:16` (`thumbnail-9x16.png`), `Privacy: Public`, `Comments/Duet/Stitch: ON`, **`Disclosure: AI-generated / AIGC label: ON (ilustrasi & VO AI)`**, `Delivery: Inbox Draft (Hubz Publisher)`.
5. **Required `metadata.md` Sections, Objection-Killer Pinned Comment & Final Lints:**
   - Include `## 4. Pinned Comment` and `## 5. Pre-Publish Checklist`.
   - **Casual Creator-Voice Pinned / First Comment (`<= 200` chars ideal, `260` hard max, Anti-Textbook Rule):** Never repeat the caption, recap numbers/data like a textbook lecture, or paste a bibliography wall in `## 4. Pinned Comment`. Write **1-2 casual spoken Indonesian sentences** like chatting with a friend (*"Jujur dulu aku juga sempat percaya..."*, zero stiff academic phrasing) + **1 natural side-picking question**, formatted as a **column-0 Markdown blockquote (`> ...`)** (`local-social-publisher/src/features/hubz-importer/parser.ts` ONLY reads lines starting with `>` at column 0 inside `## 4. Pinned Comment`). Keep the TikTok First Comment equally casual while weaving in the secondary keyword naturally. Put any optional Facebook YouTube URL or TikTok First Comment note on normal bullet lines below the blockquote so they do not overwrite the parsed `pinnedComment`.
   - **Hubz Publisher Shorts `publishing/kit.json` Contract:** Always emit `publishing/kit.json` alongside `metadata.md` using the exact `parsedHubzKitSchema` field names expected by `local-social-publisher/src/features/hubz-importer/parser.ts`: `projectTitle`, `niche`, `language`, `titleVariants`, `thumbnailVariants` (all 3 Bets with `id`, `label`, `file`, `hook`, `titleIndex`), **`youtubeCaption`** (NEVER `youtubeDescription`, which Zod strips and falls back to placeholder text), `youtubeHashtags`, `facebookCaption`, `facebookHashtags`, `instagramCaption`, `instagramHashtags`, `tiktokCaption`, `tiktokHashtags`, `socialCaption`, `socialHashtags`, `youtubeTags` (`<= 480`c), `attributionText`, and `pinnedComment` (plain text without leading `>`).
   - Full 4-step Humanizer pass: zero `bukan X melainkan Y`, zero forced triads, zero em-dashes (`U+2014`).
   - Must pass ALL FOUR (all bundled inside `scripts/`):
     - `python .agents/skills/hubz-story-skill/scripts/qc_pixel_scan.py --metadata projects/season-<N>/<ep>/publishing/metadata.md --kit projects/season-<N>/<ep>/publishing/kit.json` (`QC_CHECK_PASS`)
     - `python .agents/skills/hubz-story-skill/scripts/tiktok_lint.py --metadata projects/season-<N>/<ep>/publishing/metadata.md --script projects/season-<N>/<ep>/script.txt --keyword "<primary_keyword>"` (`TIKTOK_LINT_PASS`)
     - `python .agents/skills/hubz-story-skill/scripts/fb_caption_gen.py --check projects/season-<N>/<ep>/publishing/fb_caption.txt --yt-title "<Exact YT Title>" --mode sejarah` (`FB_CAPTION_PASS`)
     - `python .agents/skills/hubz-story-skill/scripts/ig_caption_lint.py projects/season-<N>/<ep>/publishing/ig_caption.txt` (`VERDICT READY`)

---

## 3. Clean High-CTR Dual Thumbnails (`0` Credits via `scripts/make_thumbnails.py --clean`)

Render both `16:9` (`1280x720`) and `9:16` (`1080x1920`) thumbnails using **`--clean` mode** (zero episode/source badge clutter, maximum visual contrast, strictly Gold `#FFD700` / Deep Navy `#1A1A2E` brand identity):
```powershell
python .agents/skills/hubz-story-skill/scripts/make_thumbnails.py `
  --pillar sains --clean `
  --words "KACA DI MESIN?" `
  --stat-badge "2.000°C" `
  --art-dir projects/season-<N>/<ep>/remotion/public/art --out-dir projects/season-<N>/<ep>/publishing `
  --bg bg_thumb_volcano3d.png --bg2 bg_thumb_jet3d.png --actor host_sains_1.png
```
- **Clean High-CTR Composition Rules:**
  - **Full-3D Parable Shorts (Recommended Default, 3-Bet `9:16` Hubz Signature Shorts Thumbnails):**
    1. Render **3 distinct clean subtitle-free 9:16 frames** directly from the 3D scene (`--props="props_hide.json"` via `remotion still`) into `publishing/raw_thumbs/` (`raw_bet_a.png` peak crisis/diorama beat, `raw_bet_b.png` key evidence/cutaway reveal, `raw_bet_c.png` high-contrast character beat) so raw renders never get overwritten when styling text. Focus Shorts strictly on **`9:16` portrait covers** (`thumbnail-9x16.png`, `thumbnail-bet-b.png`, `thumbnail-bet-c.png`; `--split-16x9` stays reserved for Long-Form `16:9`).
    2. Overlay bold **Hubz Signature Longform-style headlines** onto every Bet via `scripts/make_thumbnails.py --shorts-card` (`2-4` concrete words, white `#FFFFFF` + `#FFD700` gold with thick `#081424` navy stroke, optional `#38BDF8` cyan subline or tilted crimson `#DC2626` stamp ribbon, strictly inside `9:16` upper safe zone without blocking faces or focal props). Use `--align left --max-w 560` whenever a top-right 3D gauge or prop needs clearance:
       ```powershell
       python .agents/skills/hubz-story-skill/scripts/make_thumbnails.py `
         --shorts-card --src publishing/raw_thumbs/raw_bet_a.png --out publishing/thumbnail-9x16.png `
         --align left --max-w 560 --y-top 105 --line1 "BUKAN HEMAT" --line2 "LISTRIK!" --ribbon "ATURAN 90 DETIK"
       ```
    3. Keep **zero word overlap** with the YouTube title, **zero vague clickbait**, and **zero episode/source pill clutter**. Register all 3 Bets inside `kit.json` `thumbnailVariants` with matching `hook` text, then inspect every Bet plus a `160px`-wide mobile **Palm Test** preview sheet via `read_file`.
  - **Smart Hybrid Shorts (`make_thumbnails.py --clean`):** Extract clean caption-free 3D frames directly from the rendered video (`--bg` + optional `--bg2` smooth cross-blend) + expressive White-Glove Stickman pointing at the focal hazard/mystery (`--actor`), with **2-3 massive bold words** (`White` line 1 / `Gold #FFD700` line 2 with thick `#1A1A2E` stroke) that never repeat words in the YouTube title, plus at most **1 crisp numeric `--stat-badge`** (e.g. `2.000°C`): **no `S2-02 · SAINS POPULER` or source pill clutter**.
  - Locked safe zones: `9:16` focal face/headline in upper safe zone (bottom `~300px` clear of UI captions & right-side icons); `16:9` bottom-right clear of YT duration badge. Visually inspect BOTH PNGs via `read_file`.
  - **Shorts Feed Frame-0 Check:** In YouTube Shorts feeds, **Frame 0** acts as the default feed cover before custom thumbnail files. Verify Frame 0 separately via `read_file` as a clean visual contradiction poster alongside the 3-Bet covers.

---

## 4. Season 2 Obsidian Content Tracker & Phase 6 Loop

- Tracker file: `Hubz/Ngonten/Content Tracker - Season 2 Sejarah & Sains.md` (inside the user's Obsidian vault).
- Keep `> [!todo]+` ONLY on the active batch (`> [!todo]-` on completed or future batches).
- Update `updated: YYYY-MM-DD`, check off Phase 0-5 boxes, set status to `Siap Upload`, and log **Phase 6 (`48h` & `7d`)** results per [`SOCIAL_BENCHMARKS.md`](SOCIAL_BENCHMARKS.md).

---

## 5. YouTube Long-Form 16:9 Publishing Standard (`projects/longform/`)

Use this section instead of Short-Form Section 2 whenever finalizing `1920x1080` (`11-13` min, v2.0 standard) YouTube long-form episodes:

- **Title & High-CTR Simulation Framing (`38-58` chars, front-loaded timeframe + relatable habit):**
  - **Primary Winner Pattern (Proven `627K-884K` views on `5.5K` subs):** Concrete everyday Indonesian time-challenge (`Apa Jadinya Kalau 100 Hari Tanpa Gorengan?`, `30 Hari Tanpa Gula: Apa yang Berubah di Tubuhmu?`, `100 Hari Tanpa Rokok & Kopi: Ini Efek Nyatanya`). Keep `0` emoji and `0` double punctuation (`?!`).
  - Rotate across **6 proven CTR archetypes** to avoid title fatigue across consecutive uploads: (1) Everyday Time-Challenge Simulation (`35%`, e.g., `Apa Jadinya Kalau 100 Hari Tanpa Tepung & Gorengan?`), (2) Organ / Body Transformation (`20%`, e.g., `Efek Tidur Jam 10 Malam ke Otakmu (Hari 1-100)`), (3) Paradox / Reverse-Psychology (`15%`, e.g., `Kenapa Orang Tropis Malah Kurang Vitamin D?`), (4) Relatable Callout / Hidden Cost (`15%`, e.g., `Yang Stok 1 Kardus Mi Instan di Kos, Cek Ini!`), (5) Contrarian Myth-Buster (`15%`, e.g., `Kopi Tidak Pernah Memberimu Energi (Faktanya)`), and (6) Binary Contrast + Number (`<=58` chars, e.g., `Dua Kebiasaan Sama: Satu Sehat, Satu Rusak di Hari 100`). **Ban impersonal listicles** (`9 Legenda`, `9 Teknologi Kuno`) on habit/science simulation channels.
  - Brainstorm `5-10` title angles per episode, lint top contenders with `python .agents/skills/hubz-story-skill/scripts/yt_title_lint.py --title "<YT Title>" --thumb "<WORDS>"`, and ALWAYS upload all **3 Bets** into YouTube Studio **Test & Compare** from hour 0. **Semantic Relevance Guard:** Every thumbnail headline and focal visual MUST pass a 1-second topical match check with the title.
- **3-Bet Hubz Signature Thumbnails (`publishing/thumbnail-16x9.png` + `thumbnail-bet-b.png` + `thumbnail-bet-c.png`, `1280x720`) & Mandatory `kit.json` `thumbnailVariants`:**
  - Always write `publishing/kit.json` at Gate 2 with the `thumbnailVariants` array populated for all 3 Bets (`id`, `label`, `file`, `hook`, `titleIndex`) so `local-social-publisher` renders the 3-Bet visual picker and pairs each Bet automatically without manual patching:
    ```json
    "thumbnailVariants": [
      { "id": "bet-a", "label": "Bet A", "file": "thumbnail-16x9.png", "hook": "<BET A WORDS>", "titleIndex": 0 },
      { "id": "bet-b", "label": "Bet B", "file": "thumbnail-bet-b.png", "hook": "<BET B WORDS>", "titleIndex": 1 },
      { "id": "bet-c", "label": "Bet C", "file": "thumbnail-bet-c.png", "hook": "<BET C WORDS>", "titleIndex": 2 }
    ]
    ```
  - YouTube Test & Compare picks winners by **Watch Time Share** (CTR x retention), not raw clickbait clicks. Build **3 genuinely different visual bets** from our **5 Original Hubz Signature Archetypes** (strict `HubzCharacter3D` / Stickman character consistency across all 3 Bets + `#FFD700` / `#FACC15` gold accent + max 3 focal elements; **`>=2` bright/warm Bets on daytime topics**; strictly clear bottom-right `20% x 18%` safe zone for YouTube's duration badge; ban flat smiling poses without tension and ban generic corner pills like `KISAH NYATA`, `EDUKASI`, `FAKTA`, or `VIRAL`):
    1. **Hubz 3D Time-Challenge Split-Focus (Default Bet A for 30/100-Day Habit & Simulation Episodes):** Clean `48%` left text zone + `52%` right native 3D scene composition (proven `627K-884K` layout): Left side carries 2-3 huge stacked bold lines (Line 1 white timeframe e.g. `100 HARI` / `30 HARI`, Line 2-3 `#FACC15` gold or `#38BDF8` cyan core object e.g. `TANPA GORENGAN?`, anchored by a tilted crimson stamp ribbon `#DC2626` with crisp white border reading `APA JADINYA?` or `COBA BAYANGIN`); Right side renders `HubzCharacter3D` (`Aji`) with unmistakable expression inside an iconic Indonesian everyday 3D scene (*gerobak gorengan*, kitchen table, bedroom with phone glow, hospital monitor) with bottom-right kept clear of text/badges.
    2. **Hubz X-Ray Organ / Inside-Body Reveal (Bet B for Health/Habit):** Single-scene bright/clean editorial frame + expressive Stickman + luminous golden/crimson X-ray cutaway zooming into heart, brain, stomach, vessels, or wallet.
    3. **Hubz Absurd Scale & Concrete Milestone (Bet B/C):** Single-scene low-angle dynamic Stickman + 1 unmistakable visual proof object/trail translating the core figure (golden 912 KM footsteps, 38 water gallons, 260 food-delivery orders, 240 lunch boxes).
    4. **Hubz Lantern Night-Hook (Night/Mystery/Tragedy ONLY):** Deep indigo `#0F172A` lit by ONE warm `#FFD700` lantern or phone glow illuminating the Stickman's expression (reserved strictly for sleep, late-night scroll, overthinking, or mystery/tragedy episodes).
    5. **Hubz Contrast Split (Optional Bet ONLY, Never Consecutive):** Clean 2-panel contrast pairing a cool/muted problem state with warm bright `#FFD700` concrete proof, zero bottom pills (`HARI 1`/`HARI 365` pills fail mobile CTR).
  - Always inspect every generated/rendered thumbnail via `read_file` and verify the `160x90 px` mobile **Palm Test**.
- **Structured YouTube Description (`publishing/metadata.md`):**
  1. **Tight Opening Above `...more` (Zero Double-Question, Zero Spoilers):** Paragraph 1 opens with the primary Indonesian search phrase real viewers type (e.g., `efek berhenti makan gorengan 100 hari`, `efek tidur jam 10 malam`) fused into a crisp 1-2 sentence relatable hook. Paragraph 2 (`1` short sentence) states transparent simulation framing (*"Cerita ini fiksi, tapi semua perubahan pada tubuh di video ini diambil dari penelitian sungguhan"*) WITHOUT spoiling the Act 3 twist.
  2. **Single Concrete Comment Prompt:** One relatable personal choice or reflection question (`💬 ...`).
  3. **`DAFTAR ISI (CHAPTERS):`** **`8` story-driven chapters** starting strictly at `00:00`, timestamps synchronized directly from Whisper `beats.json` after audio alignment (computed at `128 WPM` in pre-VO drafts). Keep every chapter label to **`3-5` concrete curiosity-pulling words** (e.g., `"Hari 1-7: Lemas & Protes"`, `"Hari 60: Timbangan Naik Lagi"`, `"Rahasia Botol Minyak Dapur"`) so mobile YouTube scrub bars never clip the hook.
  4. **Primary-Source Research Block (`📚 SUMBER RISET`, Optional but Recommended for Health/Science):** List verified peer-reviewed journals & Indonesian institutional surveys (`Kemenkes RI`, `WHO`, `BMJ`, `Nature`, `NEJM`, with DOIs) cleanly below the chapters so viewers/reviewers can verify every claim without adding a 60-second silent reference slideshow inside the video. Omit boilerplate legal/medical disclaimer walls.
  5. **Hashtags (`3-5` Clean Lowercase Tags) & `youtubeTags` Budget (`<= 480` chars):** End with **`3-5` clean all-lowercase topical hashtags**, plus concise lowercase backend tags in `kit.json` (`youtubeTags`, strictly `sum(len(t)) + 2 * (count - 1) <= 480`; note YouTube Long-Form discovery runs primarily on title + thumbnail + watch time, so `0-10` clean tags is optimal). Validate every `kit.json` via `python .agents/skills/hubz-story-skill/scripts/qc_pixel_scan.py --kit publishing/kit.json`.
- **Facebook Long-Form Video Caption (`facebookCaption` in `kit.json`, `<= 280` chars):** Use 3 short blocks: Line 1 exact YT title -> 1-2 crisp sentences setting the relatable tension (NEVER mention video duration like `"Di video 15 menit ini..."` and NEVER spoil ending numbers or paste journal lists) -> 1 fast stance/confession question; `0` hashtags, `0` external URLs in body.
- **Pinned Comment (`> ` blockquote at column 0, `<= 260` chars, mirrored to Pre-Ending Debate):** Keep strictly **`<= 260` chars** so the closing question never hides behind YouTube's mobile `Read more` fold: write `1` short candid personal confession + close with `1` crisp binary/relatable question directly as a column-0 Markdown blockquote (`> ...`) so viewers reply immediately and multiply comment ratio.
- **Obsidian Mirror:** Keep `Hubz/Ngonten/Script/Longform/<ep-slug>.md` updated with final status (`Siap Upload`), final duration, and verified chapter timestamps.


---

## 6. Platform Distribution Rules (`v1.7.0`, Data-Backed from Publisher Analytics)

Distribution is **not** identical parity. One master video, packaging adapted per platform (publisher DB medians, Dec 2026: YouTube 353 views/video, Instagram 201, Facebook 7, TikTok untested):

- **YouTube (primary):** Shorts titles use `Kenapa [familiar subject] [counter-intuitive action] [specific Indonesian context]?`; story Shorts target 100-129s with the science payoff at 75-85% and a binary-debate pinned comment; attach the related long-form via Related Video. Long-form follows Section 5 and the v2.0 standard in `profiles/longform.md`.
- **Instagram (secondary):** Line 1 <=90 chars is the hook (there is no separate title field); end with a concrete save-bait (personal number/checklist) and ONE specific DM-share prompt naming a person type, never a generic "share this".
- **Facebook (winners-only):** Repost ONLY videos already top-quartile on YouTube/Instagram. Front-load a number/timeframe in the title, 0 hashtags/URLs in the body, YouTube link in the pinned comment. Kill criterion: if after 10 winner reposts the Facebook median stays <50 views, downgrade Facebook to a weekly winners roundup and stop per-episode Facebook production.
- **TikTok (validation batch):** Judge TikTok only on a native 5-post test of Indonesian winners (burned-in hook text in second 1, topic keyword spoken in the first 3s, search-led caption + 3-5 tags, truthful AIGC disclosure). If the 5-post median views stay below the Instagram floor (~120) after native re-editing, pause TikTok instead of feeding it parity copies.
- **Cadence:** Lock one pillar per week block (do not alternate unrelated niches daily) at the fixed 19.00 WIB slot. Measure via publisher snapshots plus YouTube Studio CTR/APV (the publisher DB stores views/likes/comments/shares/saves/reach plus YouTube retention fields: `avgViewDuration`, `avgViewPercentage`, and `estimatedMinutesWatched` when the `yt-analytics.readonly` scope is granted; impressions/CTR are NOT exposed by the Analytics API reports endpoint, verified live 2026-12-12, so CTR still comes from YouTube Studio while retention now flows automatically).
