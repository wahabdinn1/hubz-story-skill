/**
 * Hubz Story (`v1.5.0`) — Indonesian Semantic DP Subtitle Engine & Numeral Normalizer (`HubzCaptionID.tsx`)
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
}

export interface CaptionChunk {
  words: PopWord[];
  start: number;
  end: number;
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

const DEFAULT_NUMERAL_PATTERNS: NumeralPattern[] = [
  { seq: ["dua", "ribu", "dua", "puluh", "enam"], numeral: "2026" },
  { seq: ["dua", "ribu", "dua", "puluh", "lima"], numeral: "2025" },
  { seq: ["dua", "ribu", "dua", "puluh", "empat"], numeral: "2024" },
  { seq: ["dua", "ribu", "dua", "puluh", "tiga"], numeral: "2023" },
  { seq: ["dua", "puluh", "tujuh", "ribu"], numeral: "27.000" },
  { seq: ["tiga", "koma", "lima", "tujuh"], numeral: "3,57" },
  { seq: ["tiga", "belas", "koma", "sembilan", "tujuh"], numeral: "13,97" },
  { seq: ["sembilan", "belas"], numeral: "19" },
  { seq: ["delapan", "belas"], numeral: "18" },
  { seq: ["tujuh", "belas"], numeral: "17" },
  { seq: ["enam", "belas"], numeral: "16" },
  { seq: ["lima", "belas"], numeral: "15" },
  { seq: ["empat", "belas"], numeral: "14" },
  { seq: ["tiga", "belas"], numeral: "13" },
  { seq: ["dua", "belas"], numeral: "12" },
  { seq: ["sebelas"], numeral: "11" },
  { seq: ["dua", "puluh"], numeral: "20" },
  { seq: ["tiga", "puluh"], numeral: "30" },
  { seq: ["empat", "puluh"], numeral: "40" },
  { seq: ["lima", "puluh"], numeral: "50" },
  { seq: ["lima"], numeral: "5", nextMustBe: "tingkat" },
];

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
        });
        i += len;
        matched = true;
        break;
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
