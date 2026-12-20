/**
 * Hubz Story (`v1.8.0`): Indonesian Semantic DP Subtitle Engine & Numeral Normalizer (`HubzCaptionID.tsx`)
 *
 * Reusable caption module proven in `S2-09 Gunung Padang V7`:
 * 1. `normalizeIndonesianNumbers(words)`: collapses spelled-out Indonesian numbers from TTS/Whisper
 *    (`dua ribu dua puluh enam` -> `2026`, `dua puluh tujuh ribu` -> `27.000`, `tiga koma lima tujuh` -> `3,57`,
 *    `empat belas` -> `14`, `dua puluh` -> `20`, `lima tingkat` -> `5 tingkat`) into crisp visual numerals
 *    while preserving full `[first.start, last.end]` highlight timing and keeping idioms (`segi lima`) in words.
 * 2. `buildIndonesianSemanticChunks(words)`: dynamic-programming 2-4 word Indonesian phrase splitter that
 *    never strands prepositions/conjunctions (`di`, `ke`, `dari`, `yang`, `dan`, `jadi`, `hampir`) at line ends,
 *    bonds compound pairs (`Gunung Padang`, `segi lima`, `Tahun 2026`), and attaches 1-word vocatives (`Mas.`, `Pak,`).
 * 3. `<HubzCaptionID />`: clean 2-4 word active-word `#FFD426` karaoke pop overlay safe inside Shorts/Reels/TikTok UI.
 */

import React, { useMemo } from "react";

export interface PopWord {
  word: string;
  start: number;
  end: number;
  line?: number;
  speaker?: string;
}

export interface CaptionChunk {
  words: PopWord[];
  start: number;
  end: number;
  speaker?: string;
}

export interface NumeralPattern {
  seq: string[];
  numeral: string;
  nextMustBe?: string;
}

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp(t), 3);

function cleanWord(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, "");
}

const DEFAULT_NO_END_ID = new Set([
  "di", "ke", "dari", "yang", "dan", "atau", "tapi", "kalau", "bukan",
  "jadi", "pada", "untuk", "dengan", "tanpa", "oleh", "sebagai", "karena",
  "hampir", "lebih", "paling", "sedang", "masih", "belum", "sudah", "bakal",
  "mau", "bisa", "harus", "cuma", "hanya", "pak", "bu", "mas", "bang",
  "ini", "itu", "tiap", "setiap", "seluruh", "suatu", "beberapa", "bikin",
  "tahun", "zona", "segi", "dua", "tiga", "empat", "lima", "koma", "puluh",
  "ribu", "juta", "miliar", "triliun", "punden", "kekar", "batu", "karya",
]);

const DEFAULT_BONDED_PAIRS_ID = new Set([
  "segi|lima", "punden|berundak", "kekar|kolom", "zona|inti", "asia|tenggara",
  "zaman|es", "tepuk|tangan", "karya|nyata", "luar|biasa", "batu|lava",
  "lava|purba", "ruang|buatan", "universitas|indonesia", "kementerian|kebudayaan",
  "tahun|2026", "tahun|2025", "tahun|2024", "27000|tahun", "20|tahun",
  "5|tingkat", "14|hektare", "hampir|14", "dari|357",
]);

const ID_UNIT_MAP: Record<string, number> = {
  satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5,
  enam: 6, tujuh: 7, delapan: 8, sembilan: 9,
};

const ID_MONTHS = new Set([
  "januari", "februari", "maret", "april", "mei", "juni",
  "juli", "agustus", "september", "oktober", "november", "desember",
]);

const ID_MEASURE_UNITS = new Set([
  "kali", "tahun", "bulan", "minggu", "hari", "jam", "menit", "detik",
  "meter", "kilometer", "sentimeter", "milimeter", "persen", "derajat",
  "hektare", "ton", "kilogram", "gram", "liter", "tingkat", "lantai",
  "lapis", "orang", "warga", "prajurit", "kapal", "mobil", "rumah",
]);

const ID_TENS_PATTERNS: NumeralPattern[] = [];
for (const [tw, tv] of Object.entries(ID_UNIT_MAP).filter(([, v]) => v >= 2)) {
  for (const [uw, uv] of Object.entries(ID_UNIT_MAP)) {
    ID_TENS_PATTERNS.push({ seq: [tw, "puluh", uw], numeral: String(tv * 10 + uv) });
  }
}
for (const [tw, tv] of Object.entries(ID_UNIT_MAP).filter(([, v]) => v >= 2)) {
  ID_TENS_PATTERNS.push({ seq: [tw, "puluh"], numeral: String(tv * 10) });
}

const DEFAULT_NUMERAL_PATTERNS: NumeralPattern[] = [
  { seq: ["tiga", "koma", "lima", "tujuh"], numeral: "3,57" },
  { seq: ["tiga", "belas", "koma", "sembilan", "tujuh"], numeral: "13,97" },
];

function formatIndonesianInt(n: number, isYear: boolean): string {
  if (isYear || n < 1000) return String(n);
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function parseUnderThousand(tokens: string[], start: number): { value: number; len: number } | null {
  let idx = start;
  let total = 0;

  if (idx < tokens.length && tokens[idx] === "seratus") {
    total += 100;
    idx += 1;
  } else if (
    idx + 1 < tokens.length &&
    tokens[idx] in ID_UNIT_MAP &&
    ID_UNIT_MAP[tokens[idx]] >= 2 &&
    tokens[idx + 1] === "ratus"
  ) {
    total += ID_UNIT_MAP[tokens[idx]] * 100;
    idx += 2;
  }

  if (idx < tokens.length && tokens[idx] === "sepuluh") {
    total += 10;
    idx += 1;
  } else if (idx < tokens.length && tokens[idx] === "sebelas") {
    total += 11;
    idx += 1;
  } else if (
    idx + 1 < tokens.length &&
    tokens[idx] in ID_UNIT_MAP &&
    ID_UNIT_MAP[tokens[idx]] >= 2 &&
    tokens[idx + 1] === "belas"
  ) {
    total += 10 + ID_UNIT_MAP[tokens[idx]];
    idx += 2;
  } else if (
    idx + 1 < tokens.length &&
    tokens[idx] in ID_UNIT_MAP &&
    ID_UNIT_MAP[tokens[idx]] >= 2 &&
    tokens[idx + 1] === "puluh"
  ) {
    total += ID_UNIT_MAP[tokens[idx]] * 10;
    idx += 2;
    if (idx < tokens.length && tokens[idx] in ID_UNIT_MAP) {
      total += ID_UNIT_MAP[tokens[idx]];
      idx += 1;
    }
  } else if (idx < tokens.length && tokens[idx] in ID_UNIT_MAP) {
    total += ID_UNIT_MAP[tokens[idx]];
    idx += 1;
  }

  return idx > start ? { value: total, len: idx - start } : null;
}

function parseSpokenIndonesianNumber(
  words: PopWord[],
  start: number
): { numeral: string; len: number } | null {
  const line = words[start].line;
  const maxSpan = Math.min(10, words.length - start);
  const tokens: string[] = [];
  for (let k = 0; k < maxSpan; k++) {
    if (words[start + k].line !== line) break;
    tokens.push(cleanWord(words[start + k].word));
  }
  if (tokens.length === 0) return null;

  const prevWord = start > 0 && words[start - 1].line === line ? cleanWord(words[start - 1].word) : "";
  if (prevWord === "segi" || prevWord === "salah") return null;

  let idx = 0;
  let total = 0;
  let hasThousand = false;

  if (tokens[0] === "seribu") {
    total = 1000;
    idx = 1;
    hasThousand = true;
    const rem = parseUnderThousand(tokens, idx);
    if (rem) {
      total += rem.value;
      idx += rem.len;
    }
  } else {
    const head = parseUnderThousand(tokens, 0);
    if (!head) return null;
    if (head.len < tokens.length && tokens[head.len] === "ribu") {
      total = head.value * 1000;
      idx = head.len + 1;
      hasThousand = true;
      const rem = parseUnderThousand(tokens, idx);
      if (rem) {
        total += rem.value;
        idx += rem.len;
      }
    } else {
      total = head.value;
      idx = head.len;
    }
  }

  if (idx === 0) return null;

  const nextWord =
    start + idx < words.length && words[start + idx].line === line
      ? cleanWord(words[start + idx].word)
      : "";

  // Single-word 1..9: convert only when clearly a date (9 November) or explicit unit (5 tingkat, 2 meter)
  if (idx === 1 && tokens[0] in ID_UNIT_MAP) {
    if (nextWord === "pun") return null;
    const val = ID_UNIT_MAP[tokens[0]];
    if (ID_MONTHS.has(nextWord)) {
      return { numeral: String(val), len: 1 };
    }
    if (val >= 2 && ID_MEASURE_UNITS.has(nextWord)) {
      return { numeral: String(val), len: 1 };
    }
    if (val === 1 && (nextWord === "meter" || nextWord === "kilometer" || nextWord === "persen" || nextWord === "jam")) {
      return { numeral: "1", len: 1 };
    }
    return null;
  }

  const isYear =
    hasThousand &&
    total >= 1000 &&
    total <= 2099 &&
    (total % 100 !== 0 || prevWord === "tahun" || ID_MONTHS.has(prevWord));

  return { numeral: formatIndonesianInt(total, isYear), len: idx };
}

export function normalizeIndonesianNumbers(
  words: PopWord[],
  extraPatterns: NumeralPattern[] = []
): PopWord[] {
  const patterns = [...extraPatterns, ...DEFAULT_NUMERAL_PATTERNS];
  const out: PopWord[] = [];
  let i = 0;

  while (i < words.length) {
    let matched = false;
    for (const pat of patterns) {
      const len = pat.seq.length;
      if (i + len > words.length) continue;
      let ok = true;
      for (let k = 0; k < len; k++) {
        if (words[i + k].line !== words[i].line || cleanWord(words[i + k].word) !== pat.seq[k]) {
          ok = false;
          break;
        }
      }
      if (ok && pat.nextMustBe) {
        if (i + len >= words.length || cleanWord(words[i + len].word) !== pat.nextMustBe) {
          ok = false;
        }
      }
      if (ok) {
        const lastRaw = words[i + len - 1].word;
        const punct = lastRaw.match(/[.,!?]+$/)?.[0] ?? "";
        out.push({
          word: `${pat.numeral}${punct}`,
          start: words[i].start,
          end: words[i + len - 1].end,
          line: words[i].line,
          speaker: words[i].speaker,
        });
        i += len;
        matched = true;
        break;
      }
    }
    if (!matched) {
      const parsed = parseSpokenIndonesianNumber(words, i);
      if (parsed) {
        const lastRaw = words[i + parsed.len - 1].word;
        const punct = lastRaw.match(/[.,!?]+$/)?.[0] ?? "";
        out.push({
          word: `${parsed.numeral}${punct}`,
          start: words[i].start,
          end: words[i + parsed.len - 1].end,
          line: words[i].line,
          speaker: words[i].speaker,
        });
        i += parsed.len;
        matched = true;
      }
    }
    if (!matched) {
      out.push(words[i]);
      i += 1;
    }
  }
  return out;
}

function splitIndonesianClause(clause: PopWord[], bondedPairs: Set<string>): PopWord[][] {
  const n = clause.length;
  if (n <= 3) return [clause];
  if (n === 4) {
    const chars = clause.reduce((acc, w) => acc + w.word.length, 0) + 3;
    if (chars <= 27) return [clause];
  }

  const INF = 1e9;
  const dp = new Array<number>(n + 1).fill(INF);
  const prev = new Array<number>(n + 1).fill(-1);
  dp[0] = 0;

  for (let i = 0; i < n; i++) {
    if (dp[i] >= INF) continue;
    for (let k = 1; k <= Math.min(4, n - i); k++) {
      const j = i + k;
      const seg = clause.slice(i, j);
      const chars = seg.reduce((acc, w) => acc + w.word.length, 0) + (k - 1);
      if (k > 1 && chars > 29) continue;

      let cost = 0;
      if (k === 1) cost += n > 1 ? 8.5 : 0;
      else if (k === 2) cost += 1.2;
      else if (k === 3) cost += 0.45;
      else cost += 0.9 + Math.max(0, chars - 24) * 0.35;

      if (j < n) {
        const lastW = cleanWord(seg[seg.length - 1].word);
        const nextW = cleanWord(clause[j].word);
        if (DEFAULT_NO_END_ID.has(lastW)) cost += 6.5;
        if (bondedPairs.has(`${lastW}|${nextW}`)) cost += 14.0;
        const gap = clause[j].start - seg[seg.length - 1].end;
        if (gap >= 0.25) cost -= 3.5;
        else if (gap >= 0.12) cost -= 1.2;
      }

      if (dp[i] + cost < dp[j]) {
        dp[j] = dp[i] + cost;
        prev[j] = i;
      }
    }
  }

  const out: PopWord[][] = [];
  let cur = n;
  while (cur > 0) {
    const p = prev[cur] >= 0 ? prev[cur] : cur - 1;
    out.push(clause.slice(p, cur));
    cur = p;
  }
  return out.reverse();
}

export function buildIndonesianSemanticChunks(
  rawWords: PopWord[],
  opts?: {
    normalizeNumbers?: boolean;
    extraNumeralPatterns?: NumeralPattern[];
    extraBondedPairs?: string[];
  }
): CaptionChunk[] {
  const words =
    opts?.normalizeNumbers === false
      ? rawWords
      : normalizeIndonesianNumbers(rawWords, opts?.extraNumeralPatterns ?? []);

  const bonded = new Set(DEFAULT_BONDED_PAIRS_ID);
  for (const pair of opts?.extraBondedPairs ?? []) bonded.add(pair.toLowerCase());

  const byLine = new Map<number, PopWord[]>();
  for (const w of words) {
    const ln = w.line ?? 0;
    const arr = byLine.get(ln);
    if (arr) arr.push(w);
    else byLine.set(ln, [w]);
  }

  const chunks: CaptionChunk[] = [];
  const lineKeys = Array.from(byLine.keys()).sort((a, b) => a - b);

  for (const ln of lineKeys) {
    const ws = byLine.get(ln)!;
    const clauses: PopWord[][] = [];
    let cur: PopWord[] = [];
    for (let i = 0; i < ws.length; i++) {
      const w = ws[i];
      if (cur.length > 0 && w.start - cur[cur.length - 1].end >= 0.38) {
        clauses.push(cur);
        cur = [];
      }
      cur.push(w);
      const isSentenceEnd = /[.!?]$/.test(w.word);
      const isComma = /,$/.test(w.word);
      const rem = ws.length - 1 - i;
      if (isSentenceEnd) {
        clauses.push(cur);
        cur = [];
      } else if (isComma && cur.length >= 2 && rem >= 2) {
        clauses.push(cur);
        cur = [];
      }
    }
    if (cur.length > 0) clauses.push(cur);

    const merged: PopWord[][] = [];
    for (const cl of clauses) {
      if (cl.length === 1 && merged.length > 0 && merged[merged.length - 1].length <= 3) {
        const prevCl = merged[merged.length - 1];
        if (cl[0].start - prevCl[prevCl.length - 1].end < 0.38) {
          prevCl.push(cl[0]);
          continue;
        }
      }
      merged.push(cl);
    }

    for (const cl of merged) {
      for (const seg of splitIndonesianClause(cl, bonded)) {
        chunks.push({
          words: seg,
          start: seg[0].start,
          end: seg[seg.length - 1].end,
        });
      }
    }
  }
  return chunks;
}

const LONGFORM_CLAUSE_STARTERS_ID = new Set([
  "tapi", "karena", "padahal", "sedangkan", "sementara", "waktu", "pas",
  "kalau", "biar", "sampai", "lalu", "supaya", "meski", "meskipun",
  "ketika", "sambil", "apalagi", "makanya", "soalnya", "akhirnya",
]);

function splitIndonesianLongformClause(
  clause: PopWord[],
  bonded: Set<string>,
  maxWords = 10,
  maxChars = 64
): PopWord[][] {
  const n = clause.length;
  const fullChars = clause.map((w) => w.word).join(" ").length;
  if (n <= maxWords && fullChars <= maxChars) return [clause];

  const dp = new Array<number>(n + 1).fill(1e9);
  const prev = new Array<number>(n + 1).fill(-1);
  dp[0] = 0;

  for (let i = 0; i < n; i++) {
    if (dp[i] >= 1e8) continue;
    let chars = 0;
    for (let len = 1; len <= maxWords + 2 && i + len <= n; len++) {
      const seg = clause.slice(i, i + len);
      chars += (len > 1 ? 1 : 0) + seg[len - 1].word.length;
      if (len > 2 && chars > maxChars + 8) break;

      const lastRaw = seg[len - 1].word;
      const lastClean = cleanWord(lastRaw);
      const nextRaw = i + len < n ? clause[i + len].word : "";
      const nextClean = cleanWord(nextRaw);

      let cost = 0;
      // Sweet spot for calm 16:9 reading: 6-10 words
      if (len < 4) cost += i + len === n ? 14 : 26;
      else if (len < 6) cost += 5;
      else if (len <= maxWords) cost += Math.abs(len - 8) * 0.9;
      else cost += 18;

      if (chars > maxChars) cost += (chars - maxChars) * 1.8;

      if (i + len < n) {
        if (/[,;:]$/.test(lastRaw)) cost -= 12;
        if (LONGFORM_CLAUSE_STARTERS_ID.has(nextClean)) cost -= 7;
        if (DEFAULT_NO_END_ID.has(lastClean)) cost += 42;
        if (bonded.has(`${lastClean}|${nextClean}`)) cost += 36;
      }

      if (dp[i] + cost < dp[i + len]) {
        dp[i + len] = dp[i] + cost;
        prev[i + len] = i;
      }
    }
  }

  const out: PopWord[][] = [];
  let cur = n;
  while (cur > 0) {
    const p = prev[cur] >= 0 ? prev[cur] : Math.max(0, cur - maxWords);
    out.push(clause.slice(p, cur));
    cur = p;
  }
  return out.reverse();
}

/**
 * Long-Form 16:9 natural-phrase Indonesian subtitle chunker (Opsi A):
 * Keeps complete 6-10 word clauses intact (~2.2-3.8s/chunk) instead of rapid 2-4 word Shorts cuts,
 * normalizes spoken numbers to crisp numerals, and respects punctuation + Indonesian clause starters.
 */
export function buildIndonesianLongformChunks(
  rawWords: PopWord[],
  opts?: {
    normalizeNumbers?: boolean;
    extraNumeralPatterns?: NumeralPattern[];
    extraBondedPairs?: string[];
    maxWords?: number;
    maxChars?: number;
  }
): CaptionChunk[] {
  const maxWords = opts?.maxWords ?? 10;
  const maxChars = opts?.maxChars ?? 64;
  const words =
    opts?.normalizeNumbers === false
      ? rawWords
      : normalizeIndonesianNumbers(rawWords, opts?.extraNumeralPatterns ?? []);

  const bonded = new Set(DEFAULT_BONDED_PAIRS_ID);
  for (const pair of opts?.extraBondedPairs ?? []) bonded.add(pair.toLowerCase());

  const byLine = new Map<number, PopWord[]>();
  for (const w of words) {
    const ln = w.line ?? 0;
    const arr = byLine.get(ln);
    if (arr) arr.push(w);
    else byLine.set(ln, [w]);
  }

  const chunks: CaptionChunk[] = [];
  const lineKeys = Array.from(byLine.keys()).sort((a, b) => a - b);

  for (const ln of lineKeys) {
    const ws = byLine.get(ln)!;
    const spk = ws[0]?.speaker;
    const sentences: PopWord[][] = [];
    let cur: PopWord[] = [];

    for (let i = 0; i < ws.length; i++) {
      const w = ws[i];
      if (cur.length > 0 && w.start - cur[cur.length - 1].end >= 0.45) {
        sentences.push(cur);
        cur = [];
      }
      cur.push(w);
      if (/[.!?]$/.test(w.word)) {
        sentences.push(cur);
        cur = [];
      }
    }
    if (cur.length > 0) sentences.push(cur);

    // Merge tiny trailing/leading fragments inside the same line if combined still fits 1 calm phrase
    const merged: PopWord[][] = [];
    for (const s of sentences) {
      if (merged.length > 0) {
        const prevS = merged[merged.length - 1];
        const gap = s[0].start - prevS[prevS.length - 1].end;
        const combLen = prevS.length + s.length;
        const combChars = [...prevS, ...s].map((x) => x.word).join(" ").length;
        if ((prevS.length <= 3 || s.length <= 3) && gap < 0.55 && combLen <= maxWords && combChars <= maxChars) {
          prevS.push(...s);
          continue;
        }
      }
      merged.push(s);
    }

    for (const sent of merged) {
      for (const seg of splitIndonesianLongformClause(sent, bonded, maxWords, maxChars)) {
        chunks.push({
          words: seg,
          start: seg[0].start,
          end: seg[seg.length - 1].end,
          speaker: spk,
        });
      }
    }
  }
  return chunks;
}

/**
 * Calm documentary 16:9 burned-in subtitle bar (Opsi A):
 * Single wide 6-10 word natural Indonesian phrase, zero jumpy karaoke pop/scale,
 * optional speaker pill only for non-narrator characters, safe inside `bottomSafePx >= 110`.
 */
export const HubzCaptionLongformID: React.FC<{
  sec: number;
  chunks: CaptionChunk[];
  bottomPx?: number;
  /** Optional custom label map for non-narrator speakers (e.g. `{ Wanita: "SARI" }`). */
  speakerLabels?: Record<string, string>;
  /** Render the uppercase speaker pill left of dialogue captions (default false for clean film-style captions). */
  showSpeakerBadge?: boolean;
}> = ({ sec, chunks, bottomPx = 24, speakerLabels, showSpeakerBadge = false }) => {
  const activeChunk = useMemo(() => {
    for (let i = 0; i < chunks.length; i++) {
      const c = chunks[i];
      if (sec >= c.start - 0.04 && sec <= c.end + 0.14) return c;
    }
    return null;
  }, [sec, chunks]);

  if (!activeChunk) return null;

  const alpha = easeOutCubic((sec - activeChunk.start + 0.04) / 0.12);
  const rawSpk = activeChunk.speaker ?? "";
  const isDialogue = rawSpk !== "" && rawSpk.toLowerCase() !== "host" && rawSpk.toLowerCase() !== "narrator";
  const badgeText = showSpeakerBadge && isDialogue ? (speakerLabels?.[rawSpk] ?? rawSpk.toUpperCase()) : "";
  const fullText = activeChunk.words.map((w) => w.word).join(" ");

  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: bottomPx,
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
        opacity: alpha,
        zIndex: 50,
      }}
    >
      <div
        style={{
          background: "rgba(15, 23, 42, 0.78)",
          border: isDialogue ? "1.5px solid rgba(251, 113, 133, 0.85)" : "1.5px solid rgba(248, 250, 252, 0.18)",
          borderRadius: 12,
          padding: "9px 24px",
          display: "flex",
          alignItems: "center",
          gap: 12,
          maxWidth: "82%",
          boxShadow: "0 6px 20px rgba(0, 0, 0, 0.24)",
        }}
      >
        {badgeText && (
          <span
            style={{
              background: "#E11D48",
              color: "#FFFFFF",
              fontFamily: "'Plus Jakarta Sans', 'Inter', 'Segoe UI', sans-serif",
              fontSize: 17,
              fontWeight: 800,
              padding: "2px 10px",
              borderRadius: 6,
              letterSpacing: "0.04em",
              flexShrink: 0,
            }}
          >
            {badgeText}
          </span>
        )}
        <span
          style={{
            fontFamily: "'Plus Jakarta Sans', 'Inter', 'Segoe UI', sans-serif",
            fontWeight: 700,
            fontSize: fullText.length > 56 ? 29 : 32,
            lineHeight: 1.24,
            color: "#F8FAFC",
            textAlign: "center",
            letterSpacing: "0.005em",
          }}
        >
          {fullText}
        </span>
      </div>
    </div>
  );
};

export const HubzCaptionID: React.FC<{
  sec: number;
  chunks: CaptionChunk[];
  topPct?: string;
  activeColor?: string;
}> = ({ sec, chunks, topPct = "62.5%", activeColor = "#FFD426" }) => {
  const activeChunk = useMemo(() => {
    for (let i = 0; i < chunks.length; i++) {
      const c = chunks[i];
      if (sec >= c.start - 0.04 && sec <= c.end + 0.14) return c;
    }
    return null;
  }, [sec, chunks]);

  if (!activeChunk) return null;

  const popIn = easeOutCubic((sec - activeChunk.start + 0.04) / 0.12);

  return (
    <div
      style={{
        position: "absolute",
        left: 56,
        right: 56,
        top: topPct,
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "center",
        alignItems: "center",
        gap: "12px 18px",
        pointerEvents: "none",
        transform: `translateY(${(1 - popIn) * 14}px) scale(${0.94 + popIn * 0.06})`,
      }}
    >
      {activeChunk.words.map((w, idx) => {
        const isCurrent = sec >= w.start - 0.03 && sec <= w.end + 0.08;
        const wordPop = isCurrent ? 1.0 + 0.09 * Math.sin(clamp((sec - w.start) / 0.16) * Math.PI) : 1.0;
        return (
          <span
            key={`${w.start}-${idx}`}
            style={{
              fontFamily: "'Montserrat', 'Segoe UI', 'Arial Black', sans-serif",
              fontWeight: 900,
              fontSize: activeChunk.words.length >= 4 ? 58 : 66,
              lineHeight: 1.12,
              letterSpacing: "-0.015em",
              color: isCurrent ? activeColor : "#FFFFFF",
              WebkitTextStroke: "14px #0E1017",
              paintOrder: "stroke fill",
              textShadow: "0 8px 18px rgba(0,0,0,0.62)",
              transform: `scale(${wordPop})`,
              display: "inline-block",
            }}
          >
            {w.word}
          </span>
        );
      })}
    </div>
  );
};
