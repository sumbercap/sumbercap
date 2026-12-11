import { decode, encode } from "gpt-tokenizer";

export const STOP_ID = new Set(("yang dan di ke dari untuk pada dengan ini itu atau adalah akan juga dalam tidak oleh sebagai saya kami kita mereka dia anda ada telah sudah bisa dapat lebih karena sehingga agar bagi serta namun tetapi saat ketika jika bila para suatu setiap antara hingga sampai setelah sebelum secara hal lain tersebut yaitu yakni apa siapa mana bagaimana kapan mengapa").split(" "));
export const STOP_EN = new Set(("the a an and or of to in on at for with by from as is are was were be been being this that these those it its not no but if then than so such can could will would should may might do does did have has had i you he she we they them his her our your their what which who whom how when where why into over under about between through during before after above below up down out off again further once here there all any both each few more most other some own same too very").split(" "));

export function tokenize(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

export function stopwordsFor(lang: "auto" | "id" | "en"): Set<string> {
  if (lang === "id") return STOP_ID;
  if (lang === "en") return STOP_EN;
  return new Set([...STOP_ID, ...STOP_EN]);
}

export function countTokens(text: string): number {
  return encode(text).length;
}

export function truncateToTokens(text: string, max: number): string {
  const ids = encode(text);
  return ids.length <= max ? text : decode(ids.slice(0, max));
}

/** Heuristik bahasa: bandingkan jumlah kata umum Indonesia dan Inggris. Null bila bukti terlalu sedikit. */
export function detectLanguage(text: string): "id" | "en" | null {
  const words = tokenize(text.slice(0, 20000));
  let id = 0, en = 0;
  for (const w of words) {
    if (STOP_ID.has(w) && !STOP_EN.has(w)) id++;
    else if (STOP_EN.has(w) && !STOP_ID.has(w)) en++;
  }
  if (id + en < 8) return null;
  return id > en ? "id" : "en";
}

const LINK = /\[([^\]]*)\]\((?:[^()]|\([^()]*\))*\)/g;
/** Mengganti tautan markdown `[teks](url)` dengan teksnya saja. */
export function stripLinks(text: string): string {
  return text.replace(LINK, "$1");
}

/** Menebak bahasa query dari kata umum khas masing-masing bahasa. Seri jatuh ke Inggris. */
export function guessLanguage(query: string): "id" | "en" {
  let id = 0, en = 0;
  for (const w of tokenize(query)) {
    if (STOP_ID.has(w) && !STOP_EN.has(w)) id++;
    else if (STOP_EN.has(w) && !STOP_ID.has(w)) en++;
  }
  return id > en ? "id" : "en";
}

const PREFIX_ID = ["memper", "member", "mempe", "menge", "meng", "meny", "mem", "men", "me", "peng", "peny", "pem", "pen", "per", "pe", "ber", "ter", "di", "ke", "se"];
const SUFFIX_ID = ["kan", "nya", "lah", "kah", "an"];

/** Stemming Indonesia sangat ringan: dua awalan lalu satu akhiran, tanpa kamus. Sama untuk query dan dokumen sehingga konsisten. */
export function stemId(w: string): string {
  let s = w;
  for (let pass = 0; pass < 2; pass++) {
    const p = PREFIX_ID.find((x) => s.startsWith(x) && s.length - x.length >= 4);
    if (!p) break;
    s = s.slice(p.length);
  }
  const f = SUFFIX_ID.find((x) => s.endsWith(x) && s.length - x.length >= 4);
  return f ? s.slice(0, -f.length) : s;
}

/** Stemming Inggris sangat ringan: satu akhiran umum lalu 'e' penutup. */
export function stemEn(w: string): string {
  if (w.length <= 3) return w;
  let s = w;
  const f = ["ing", "ed", "ly", "es", "s"].find((x) => s.endsWith(x) && s.length - x.length >= 3);
  if (f) s = s.slice(0, -f.length);
  if (s.length > 4 && s.endsWith("e")) s = s.slice(0, -1);
  return s;
}

const IMAGE = /!\[[^\]]*\]\((?:[^()]|\([^()]*\))*\)/g;
/** Membuang gambar dan mengubah tautan menjadi teks biasa, tanpa menyentuh blok kode. Alamat sumber halaman tetap ada di hasil. */
export function linksToText(md: string): string {
  return md.split(/(```[\s\S]*?```|`[^`\n]+`)/g).map((part, i) => (i % 2 === 1 ? part : stripLinks(part.replace(IMAGE, "")))).join("");
}
