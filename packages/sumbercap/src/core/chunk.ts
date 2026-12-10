import { countTokens, stopwordsFor, tokenize, truncateToTokens } from "./text.js";

export interface RawChunk {
  index: number;
  text: string;
  headingPath: string[];
  tokens: number;
}

const TARGET = 300;
const MAX = 450;

function blocksOf(md: string): string[] {
  const out: string[] = [];
  let cur: string[] = [];
  let fenced = false;
  for (const line of md.split("\n")) {
    if (/^```/.test(line)) fenced = !fenced;
    if (!fenced && line.trim() === "") {
      if (cur.length) { out.push(cur.join("\n")); cur = []; }
    } else cur.push(line);
  }
  if (cur.length) out.push(cur.join("\n"));
  return out;
}

function splitLong(text: string): string[] {
  const parts = text.split(/(?<=[.!?])\s+|\n/).filter(Boolean);
  const out: string[] = [];
  let cur = "";
  let curTok = 0;
  for (const p of parts) {
    const t = countTokens(p);
    if (curTok + t > TARGET && cur) { out.push(cur); cur = ""; curTok = 0; }
    if (t > MAX) { out.push(truncateToTokens(p, MAX)); continue; }
    cur = cur ? `${cur} ${p}` : p;
    curTok += t;
  }
  if (cur) out.push(cur);
  return out;
}

/** Memotong markdown per judul. Target sekitar 300 token per potongan, tanpa tumpang tindih. */
export function splitIntoChunks(markdown: string): RawChunk[] {
  const chunks: RawChunk[] = [];
  const stack: { level: number; text: string }[] = [];
  let cur: string[] = [];
  let curTok = 0;
  let hasBody = false;
  let curPath: string[] = [];

  const flush = (): void => {
    if (cur.length && hasBody) {
      const text = cur.join("\n\n");
      chunks.push({ index: chunks.length, text, headingPath: curPath, tokens: countTokens(text) });
    }
    cur = []; curTok = 0; hasBody = false;
  };
  const path = (): string[] => stack.map((s) => s.text);

  for (const block of blocksOf(markdown)) {
    const h = /^(#{1,6})\s+(.*)$/.exec(block.split("\n")[0] ?? "");
    if (h && !block.includes("\n")) {
      flush();
      const level = (h[1] ?? "#").length;
      while (stack.length && (stack[stack.length - 1]?.level ?? 0) >= level) stack.pop();
      stack.push({ level, text: (h[2] ?? "").trim() });
      curPath = path();
      cur = [block];
      curTok = countTokens(block);
      continue;
    }
    const t = countTokens(block);
    if (t > MAX) {
      flush();
      curPath = path();
      for (const piece of splitLong(block)) {
        chunks.push({ index: chunks.length, text: piece, headingPath: curPath, tokens: countTokens(piece) });
      }
      continue;
    }
    if (curTok + t > TARGET && hasBody) { const hp = path(); flush(); curPath = hp; }
    if (!cur.length) curPath = path();
    cur.push(block);
    curTok += t;
    hasBody = true;
  }
  flush();
  return chunks;
}

/** Skor BM25 (k1 = 1,2; b = 0,75) berskala 0 sampai 1. Korpus = semua potongan dalam satu panggilan. */
export function bm25(chunks: RawChunk[], query: string, lang: "auto" | "id" | "en"): number[] {
  const stop = stopwordsFor(lang);
  const qTerms = [...new Set(tokenize(query).filter((w) => w.length > 1 && !stop.has(w)))];
  if (qTerms.length === 0 || chunks.length === 0) return chunks.map(() => 0);
  const docs = chunks.map((c) => tokenize(`${c.headingPath.join(" ")} ${c.text}`).filter((w) => !stop.has(w)));
  const N = docs.length;
  const avgdl = docs.reduce((s, d) => s + d.length, 0) / N || 1;
  const df = new Map<string, number>();
  for (const q of qTerms) df.set(q, docs.filter((d) => d.includes(q)).length);
  const k1 = 1.2, b = 0.75;
  const raw = docs.map((d) => {
    const tf = new Map<string, number>();
    for (const w of d) tf.set(w, (tf.get(w) ?? 0) + 1);
    let s = 0;
    for (const q of qTerms) {
      const f = tf.get(q) ?? 0;
      if (!f) continue;
      const n = df.get(q) ?? 0;
      const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
      s += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.length) / avgdl)));
    }
    return s;
  });
  const max = Math.max(...raw);
  return max > 0 ? raw.map((s) => Math.round((s / max) * 1000) / 1000) : raw.map(() => 0);
}

export interface Candidate {
  pageIdx: number;
  chunk: RawChunk;
  score: number | null;
}

function shingles(text: string): Set<string> {
  const w = tokenize(text);
  const out = new Set<string>();
  for (let i = 0; i + 3 < w.length; i++) out.add(w.slice(i, i + 4).join(" "));
  if (out.size === 0) out.add(w.join(" "));
  return out;
}
function jaccard(a: Set<string>, b: Set<string>): number {
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  const uni = a.size + b.size - inter;
  return uni === 0 ? 0 : inter / uni;
}

/** Memilih potongan terbaik sampai batas token: satu terbaik per halaman dulu, lalu sisanya menurut skor. Hasil menurut urutan asli. */
export function selectChunks(cands: Candidate[], budgetTokens: number): Candidate[] {
  const ranked = [...cands].sort((a, b) => {
    const d = (b.score ?? 0) - (a.score ?? 0);
    return d !== 0 ? d : a.pageIdx - b.pageIdx || a.chunk.index - b.chunk.index;
  });
  const chosen: Candidate[] = [];
  const prints: Set<string>[] = [];
  let used = 0;
  const take = (c: Candidate, allowTruncate: boolean): boolean => {
    const fp = shingles(c.chunk.text);
    if (prints.some((p) => jaccard(p, fp) >= 0.8)) return false;
    let cand = c;
    if (used + c.chunk.tokens > budgetTokens) {
      const room = budgetTokens - used;
      if (!allowTruncate || room < 50) return false;
      const text = truncateToTokens(c.chunk.text, room);
      cand = { ...c, chunk: { ...c.chunk, text, tokens: countTokens(text) } };
    }
    chosen.push(cand);
    prints.push(fp);
    used += cand.chunk.tokens;
    return true;
  };
  const seenPages = new Set<number>();
  for (const c of ranked) {
    if (seenPages.has(c.pageIdx)) continue;
    seenPages.add(c.pageIdx);
    take(c, chosen.length === 0);
  }
  for (const c of ranked) {
    if (chosen.some((x) => x.pageIdx === c.pageIdx && x.chunk.index === c.chunk.index)) continue;
    take(c, false);
  }
  return chosen.sort((a, b) => a.pageIdx - b.pageIdx || a.chunk.index - b.chunk.index);
}
