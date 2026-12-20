# Topic Profile: Long-Form 16:9 YouTube Simulation & Documentary (`--pillar longform`)

Load this profile whenever planning, scripting, producing, or publishing horizontal `16:9` (`1920x1080 @ 30 fps`) long-form storytelling videos (`11-13` min, mid-roll eligible) under `projects/longform/<ep-slug>/` across our Long-Form tracks: (A) `v2.2 Story` Everyday Indonesian Workplace, Money, Moral Dilemmas & Kosan/Office Psychological Horror connected to the Season 3 cast universe (`lf-10..lf-17` new slate), (B) Everyday Habit Simulations (`lf-01`, `lf-06`, `lf-09`), and (C) Popular Science & History Documentaries (keeping strict `0` Prophet face/body Adab Guard on Islamic topics).

---

## 1. Script, Mini-Mystery Arc Engine & Obsidian Mirror (Gate 1)

- **Length, Tempo & Punchy Multi-Cast Voice (`11-13` min · `1,350-1,650` words @ `122-134 WPM`, `hubz-id-cast`):**
  - Forensic benchmark (`@apa_jadinya_kalo`, `627K-884K` views on `5.5K` subs) proves Indonesian viewers stay longer on an unhurried, immersive storytelling cadence (**`122-134 WPM`**) driven by active dialogue and tight beats rather than a rushed `150 WPM` lecture.
  - **Punchy Spoken Rhythm (`8-15` words average, `<= 34` words/line hard cap):** Keep narrator lines visual and conversational (*"teman nongkrong yang riset bareng"*), ZERO raw digits, ZERO em/en dashes, ZERO stiff essay phrases (`merupakan`, `sehingga`, `namun`, `yakni`, `yaitu`, `oleh karena itu`, `Poin pertama..keempat`, `Secara fisiologis`, `berkaitan dengan`, `"Sampai jumpa di..."`). Translate stats into physical objects on screen rather than writing 30-to-40-word prose walls.
  - **Multi-Cast Dialogue & `v2.2 Story` Standard (`25-35%` Documentary / `45-65%` `v2.2 Story` Dialogue, `>= 2` non-Host speakers):** `Aji` MUST talk directly inside scenes (`Aji:` via `hubz-id-cast` -> `id-id-podcaster-1`) alongside `Cindy:`/`Sari:` (`id-id-storyteller-1`), `Pak Joko:` (`id-id-assistant-1`), `Ibu:` (`id-id-tutor-1`), `Pria2:`, or `Petugas:`. For `v2.2 Story` drama/money/horror scripts (`45-65%` dialogue), run `extract_longform_script.py` with zero preaching, zero academic lecture blocks, and **`0%` `ProofClipCard` / `data-stack` interruptions**. Keep inline `[cue]` delivery notes in Section 2 tables and inject them into `script.txt` right before TTS so word counting stays accurate.
  - **Anti-Preach Human Protagonist Rule (Zero Predictable Angel vs Victim Template):** Ban the formula where an unrealistically disciplined protagonist (`Aji`) effortlessly beats a careless coworker (`Cindy`) who falls ill at month 9 and converts at month 11. Give the protagonist real flaws, failed shortcuts, cravings, or missteps, and NEVER leak the ending outcome in line 3.
  - **3 to 4 Escalating Mini-Mystery Arcs (Replaces Monotone Calendar Roll-Call):** Never structure an episode as *"minggu kedua... minggu ketiga... bulan ketiga... bulan keenam..."*. Chain **3 to 4 Mystery Loops** (~`2.5-3.0` min each), where solving Question `N` exposes Anomaly `N+1`:
    1. **Cold-Open Paradox (`0:00 - 0:30`, `32-35%` active motion, `4-6` visual cuts):** Open mid-sensory Indonesian scene confirming the title/thumbnail tension and naming the concrete mystery object (`botol minyak cokelat`, `struk seratus meter`, `kardus di pojok lemari`) without spoiling who succeeds or fails.
    2. **Mystery Loop 1 (`0:30 - 3:30`):** Protagonist tries an intuitive assumption or shortcut -> suffers an unexpected physical backlash -> `2-3` tight narrator lines uncover **Cause 1** (paired with tactile Indonesian scale and `SKI Kemenkes` / `WHO` / `BMKG` reality check) -> exposes **Anomaly 2**.
    3. **Mystery Loop 2 (`3:30 - 6:30`, Mid-Video Retention Spike):** Combine everyday Indonesian social friction (*rapat kantor*, *arisan*, *makan siang*) + **1 Mid-Video Confessional Question** (`"Sebentar, jawab jujur..."` at `4:30-6:00`) + **1 Surprising Research or Historical Detour** (`gflow` editorial cutaway / `<HubzDataSketch />` / `<ProofClipCard />`) -> uncovers **Cause 2** and plants **Double Chekhov's Gun** (`1` physical prop + `1` concrete number).
    4. **Mystery Loop 3 & Human-Stakes Crisis (`6:30 - 10:30`):** Protagonist's blind spot or neglected trigger collides with a real work or family deadline (`Ticking Clock` tension, non-comedic stakes) -> resolved using the exact science discovered earlier.
    5. **Anti-Extremist Nuance + 3 Tomorrow-Morning Steps + Warm Callback (`10:30 - end`):** Explicitly distinguish observational vs causal science in VO (*"itu studi pengamatan, belum tentu penyebab langsung"*, *"baru di hewan uji, belum pasti manusia"*), deliver 3 small actions viewers can test tomorrow morning, echo the opening physical object/moment, and end with a binary comment debate mirrored in the column-0 `> ` Pinned Comment. **NEVER** append a 60-second silent reference slideshow to the MP4 (put DOIs cleanly in the YouTube description).
  - **Gold Long-Form Opening & Banter Benchmark (Match This Rhythm):**
    ```text
    Host: Hujan jam sebelas malam, tapi panci di dapur kos Aji malah kosong melompong.
    Host: Di sebelah kirinya, Cindy lagi menatap dua bungkus mi instan sambil memegang keningnya.
    Cindy: Ji, serius kardusmu dibuang semua? Hujan segini nggak mungkin tahan cuma minum air putih.
    Aji: Bukan dibuang, Cin. Baru hari kelima aku ganti stok, eh jam sepuluh pagi malah udah gemetar lagi.
    Host: Di situlah keanehan pertamanya muncul. Aji kira berhenti mi bakal langsung bikin enteng.
    Host: Yang kejadian malah kebalik. Dua bungkus kemarin ternyata nyimpan seribu lima ratus miligram garam, dan otaknya lagi menagih cepatnya gula darah melonjak.
    Aji: Berarti yang bikin lemas bukan cuma kurang kalori, dong?
    Cindy: Atau jangan-jangan porsi warung depan semalam ada bumbu rahasianya lagi?
    ```
  - **Single-Pillar Channel Discipline (New Channels `<1,000` Subs):** Lock consecutive uploads to one coherent audience pillar rather than alternating unrelated listicles.
- **Canonical Obsidian `.md` Script Contract (`Hubz/Ngonten/Script/Longform/<ep-slug>.md`):** Every long-form script uses 4 locked blocks: YAML frontmatter (`title`, `format: "longform-16x9"`, `duration_target: "11-13 min"`, `pillar`, `voice_preset: "hubz-id-cast"`, `status`, `sources` with live URLs/DOIs) -> `## 1. Packaging dan strategi CTR` (title rotated cleanly across CTR archetypes, 3-Bet `16:9` thumbnails led by 3D Time-Challenge Split-Focus Bet A, `8` story chapters starting `00:00`, `script.txt` path, and column-0 `> ` Pinned Comment) -> `## 2. Blueprint visual, audio, dan cast` -> `## 3. Naskah lengkap` (`### \`00:00\` ...` headings + sequential numbered `1. \`Host:\` ...` / `\`Aji:\`` / `\`Cindy:\`` / `\`Pak Joko:\`` / `\`Ibu:\`` / `\`Sari:\`` lines). Mirror to `projects/longform/<ep-slug>/PRODUCTION_BLUEPRINT.md` and `script.txt` after Gate 1 approval.
- **STOP AT GATE 1:** Wait for explicit user approval of verified sources, blueprint, script, and asset plan before generating VO, screenshots, or 3D assets.

---

## 2. Primary-Source Verification & Credibility Guard

- **Authoritative Sources & Scientific Honesty:** Verify every statistic, survey, clinical trial, and guideline live against primary institutions (`kemkes.go.id`, `who.int`, `nature.com`, `bmj.com`, `nejm.org`, `pubmed.ncbi.nlm.nih.gov`, `bmkg.go.id`, `idf.org`). Always include honest scientific nuance (observational vs RCT, animal vs human). Never label fictional simulations `"Kisah Nyata"`; state transparently *"Cerita ini fiksi, tapi semua perubahan tubuh/faktanya diambil dari riset sungguhan"* and list full DOIs in the YouTube description.
- **Optional Real Webpage Proof (`scripts/capture_proofs.py`):** When showing an exact institutional document or study headline, capture real webpages (`1-3` key proofs per episode) via Chrome `--headless=new`:
  ```powershell
  python .agents/skills/hubz-story-skill/scripts/capture_proofs.py `
    --md <Hubz/Ngonten/Script/Longform/lf-XX.md> `
    --out-dir projects/longform/<ep-slug>/remotion/public/proofs
  ```
- **Script Extraction & Pre-TTS Lint (`scripts/extract_longform_script.py`):** Before calling `gemini_tts_gen.py`, extract and validate deterministically (`0` digits, `0` stiff textbook phrases, `0` em/en dashes, `1,350-1,650` words, `>= 22%` direct dialogue, `>= 2` non-Host speakers so `Aji:` speaks, `<= 34` words/line cap, column-0 Pinned Comment):
  ```powershell
  python .agents/skills/hubz-story-skill/scripts/extract_longform_script.py `
    --md <Hubz/Ngonten/Script/Longform/lf-XX.md> `
    --out projects/longform/<ep-slug>/script.txt --min-words 1350 --max-words 1650
  ```
  (Pass `--solo` only for true single-speaker documentaries.)

---

## 3. Quality-First 3D + Kinetic 2D Cutaway Visual Architecture (`75-85%` 3D / `10-15%` 2D)

Proven architecture for `1920x1080 @ 30 fps` (`11-13` min = `~23,400-28,000` frames) tuned for Intel iGPU / `16 GB RAM` laptops while honoring the **Quality-First Visual Budget** (`STYLE.md`). Keep the viewer inside the animated story world (`~75-85%` of runtime) instead of pulling them into boring slide decks:

1. **Native 3D Indonesian Living Worlds & Diegetic 3D Data (`~75-85%` of runtime):**
   - Use **`assets/HubzCharacter3D.tsx`** (pure-black 3D Bezier limbs + dynamic shoulder-girdle lift + inverted-hull outlines + 30fps `extract_lipsync.py` vowel lip-sync + choreographed `dt` acting) inside **Reusable Indonesian 3D "Lid-Off" Cutaway Room Sets** (`kamar kos/tidur`, `dapur Indonesia`, `kantor`, `jalan perumahan & gerobak`, `ruang klinik/RS`) built from compressed CC0 `.glb` assets (`useGLTF` + Draco) and clean procedural meshes.
   - Replace prose explanations with **Diegetic 3D Visuals inside the scene**: use `<HubzDataStack3D />` (`InstancedMesh` stacks of noodle cartons, gorengan oil bottles, coin/receipt piles), `createXRayThicknessMaterial()` + `HubzXRayColorizerShader` (organ/sodium/vessel scans), `createCutawayDyeMaterial()` (45-degree hatched mechanical/organ cutaways), 3D wall clocks, kitchen pots, and calendar/receipt props inside the 3D camera frame.
   - **Laptop Render Speed Architecture (`3-4x` faster on Intel iGPU without stripping craft):** Reserve heavy full-scene `LemoPostFX3D` `GTAO/DoF` strictly for Hooks (`0-30s`), Hero cutaways, and Climax shots; keep routine dialogue rooms fast using `createCelGradientMap()` + `warmUmberShade()` (`assets/HubzOpuscar3DFX.tsx`) + **`assets/HubzRoomAmbience3D.tsx`** (`<RoomHemisphereBounce />`, `<WindowSunbeams3D />`, `<FloorContactBlob3D />`, `<LampLightPool3D />`, `useWindowBackdropTexture()`, `<AmbientDustMotes3D />`/`<SteamWisps3D />`, `<AmbienceGradeOverlay />`) with frozen static shadow maps and zero shader recompiles.
   - Enforce the **Hard 3D Asset Craft & Anti-Clipping Lock** (`SKILL.md` & `STYLE.md` Section 3.5): zero leg sinking, `dx >= 1.00` with `pak-joko` wide-brim hat, zero stacked overhang, literal VO-to-action.
   - **Zero Disguised 3D Whiteboards or Teacher Poses:** Strictly BAN 3D wall signboards (`stackBoardTex`, `xrayBoardTex`, `useWallSignTexture` stat boards) behind characters and limit `point-map` teacher poses to **`<= 4` total across the entire episode**. Use real dramatic acting (`hold-phone`, `facepalm`, `shake-head`, `shrug`, `nod`, `clap`) instead of pointing at lecture walls.
2. **Opuscar Animated Graphs & Hard Ban on Static Presentation Boards (`~10-15%` max 2D Cutaway Budget):**
   - **Mandatory Graph Style (`assets/HubzDataSketch.tsx` + `dataviz_sonify.py`):** Use **`HubzDataSketch.tsx`** (Opuscar cream-paper world-space 2D camera tracking a live red-blue drawing pencil, ratchet rescales, and encoding morphs) for **ALL** charts, financial trends, and numerical breakdowns instead of static `HubzWhiteboardCard` or 3D signboard textures.
   - **Strictly forbidden:** 2-column bullet lists (`split` layouts), 4-box multi-badge grids (`items` walls), static text cards lasting `> 6s`, or pulling viewers out of 3D just to read paragraphs on a whiteboard slide.
   - **Allowed Non-Graph 2D Cutaways Only (`<= 10-15%` total runtime, unmount `<ThreeCanvas>` during full-frame 2D beats):**
     1. **Animated Opuscar Motion Graph (`<HubzDataSketch />`):** Primary choice for every numerical/data beat (`dataviz_sonify.py` synced).
     2. **Editorial Visual Metaphor Plate (`HubzWhiteboardCard` `kind="visual"` SAJA):** Render `gflow-cli` (`0`-credit) editorial comic/sketch stills (`4-6s` max hold) with smooth Ken Burns zoom/pan and zero bullet walls.
     3. **Verified Study / Webpage Proof (`<ProofClipCard />` / `<HubzArchiveLoupe />`):** Documentary/Science tracks only (`1-3` real captures max, **`4-6s` max hold**; **`0%` in `v2.2 Story`** fiction/drama/horror episodes).
   - Preserve frame-0 first element visibility and `bottomSafePx >= 110` so calm `Opsi A` **`<HubzCaptionLongformID />`** phrase subtitles (`buildIndonesianLongformChunks()`, `6-10` words / `<= 64` chars, compact non-narrator speaker badge, zero karaoke jump) never collide with visual edges.
3. **Hard `3-5s` Camera Cut Rhythm & Anti-Stall Guard:** Keep **`0:00 - 0:30`** high-energy (`32-35%` active motion, `5-7` visual cuts) and enforce a **hard `3-5s` max per camera framing**. Any spoken line longer than `6s` MUST split into `2-3` motivated angles (`wide` -> `close-up expression` -> `prop insert` / `over-the-shoulder`) so scenes never look frozen (`< 8%` static bins).
4. **Fast Local Remotion Render (`Core Ultra / Intel iGPU`):**
   - Strictly avoid CSS `filter: drop-shadow` on animated elements and full-screen `<svg><pattern>` grids.
   - Run `python scripts/qc_pixel_scan.py --audit-3d projects/longform/<ep-slug>/remotion/src` AND render/inspect 100% per-shot calibration stills (`scripts/calibrate_stills.py --keep-stills`) across EVERY room set, 2-character interaction, 3D data prop, and 2D cutaway to catch asset leaks and visual defects. STOP at Gate 1.5 for user go-ahead BEFORE running full `npx remotion render` (unless waived upfront).
   - Render silent video using cached `chrome-headless-shell.exe` with `--concurrency=8 --image-format=jpeg --jpeg-quality=90 --muted --gl=angle`, then mux 48 kHz mastered audio via `scripts/master_mux.py`.

---

## 4. Long-Form Audio, Multi-Cast Cast & Chunked Alignment

- **VO Engine (`gemini-3.8-flash-tts` via `v1beta/interactions`):**
  - Default multi-cast (`Aji:` + `Cindy:`/`Sari:`/`Pak Joko:`/`Ibu:`): `--pillar longform --preset hubz-id-cast` (`Host`/`Pak Joko`/`Petugas`=`id-id-assistant-1`, `Aji`/`Pria2`=`id-id-podcaster-1`, `Wanita`/`Cindy`/`Sari`=`id-id-storyteller-1`, `Ibu`=`id-id-tutor-1`), synthesized per-turn via single-speaker calls so every character timbre stays 100% distinct (`Aji` sounds youthful/expressive via `id-id-podcaster-1`, separate from `Host` narrator `id-id-assistant-1`). Fallback solo (`hubz-id-male`) or strict 2-voice (`hubz-id-duet`) only when specified.
  - **Target pace: `122-134 WPM`** (`1,350-1,650` words land inside `11-13` min).
  - **Scene-Adaptive Delivery & Free-Tier Quota Guard:** Vary `speech_metadata.style` gently per mystery loop and cache speaker-pure chunks to `audio/duet_chunks/` so reruns resume cleanly (`10 req/day/key`).
- **Speaker-Pure Chapter Chunks, Alignment & 30fps Lip-Sync:** Split into speaker-pure chapter chunks (`<=10` lines/chunk), run per-chunk RMS matching + active speech trimming + chunk-local Whisper `large-v3-turbo` alignment -> `audio/narration.mp3`, `remotion/src/word_pop.json`, `remotion/src/beats.json`, `out/subtitles_id.srt`, plus `scripts/extract_lipsync.py` -> `remotion/src/lip_sync.json` for 30fps `HubzCharacter3D` vowel lip-sync.
- **48 kHz Score, Foley, J/L-Cuts & Phone-Speaker Master:** Build a warm acoustic/documentary real-instrument bed via `scripts/audio_engine/` sitting around `-26 dB` under VO (no pads below `C3`, give bass 2nd/3rd harmonics) + realistic foley via `earshot` / synthetic micro-SFX via `sfx.py` (`audio/sfx_events.json`). Build at least **2 J-Cut or L-Cut audio bridges** (`0.4-0.8s`) and **2 deliberate real silences** (`0.5-1.0s` before major mystery turns). Mix via `scripts/addmusic.py --voice-pocket --low-end-guard` and master via `scripts/master_mux.py` (`48 kHz` stereo AAC `256k`, `-14.0 LUFS`, True Peak `<= -1.0 dBTP`).

---

## 5. Gate 2 Publishing & QA

- Pass **QA Check 3**: `scripts/qc_pixel_scan.py --video <mp4>`, `scripts/qc.py --render <mp4> --max-still 4 --ignore-bottom-pct 22` (verifying `-14.0 LUFS`, `<= -1.0 dBTP`, zero `>4s` frozen camera stalls, zero black gaps), and zero dead silence (`ffmpeg -af silencedetect=noise=-45dB:d=2.5`). Then run **QA Check 4**, a **100% All-Distinct-Scene Visual Leak & Script-Alignment Audit** across every unique scene + `0.2s` action strips before Gate 2 approval.
- Verify programmatically before publish: exact YouTube title character count, arithmetic consistency across all script numbers, and `0` em/en dashes across script, metadata, and 2D cutaways.
- Follow [`references/PUBLISHING.md`](../PUBLISHING.md) **Section 5 (YouTube Long-Form 16:9 Publishing Standard)** for title linting (`yt_title_lint.py`), Whisper-synced `DAFTAR ISI (CHAPTERS)` (`8` crisp 3-5 word chapters), `3-5` clean lowercase hashtags, `youtubeTags <= 480` chars, 3-Bet `16:9` **Full-Scene Bright/High-Contrast Cinema** Bet A thumbnails (`1280x720`, max `2-3` huge words + 1 giant object/expression, retiring dark cramped left-sidebar text blocks proven low-CTR), `> ` blockquote Pinned Comment (`<= 260` chars), and mandatory `publishing/kit.json` verified via `scripts/qc_pixel_scan.py --kit publishing/kit.json`. Sync final duration, timestamps, and status (`Gate 2 Review` -> `Siap Upload`) to the Obsidian mirror.
