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
