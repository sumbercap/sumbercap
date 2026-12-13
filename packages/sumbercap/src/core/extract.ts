import { createHash } from "node:crypto";
import { parseHTML } from "linkedom";
import { Readability } from "@mozilla/readability";
import TurndownService from "turndown";
import { detectLanguage, linksToText } from "./text.js";

export interface Extracted {
  title: string | null;
  published: string | null;
  language: string | null;
  markdown: string;
  contentHash: string;
}

const JUNK = "script,style,noscript,iframe,form,nav,footer,aside,template,svg,[hidden],[aria-hidden='true'],[style*='display:none'],[style*='display: none']";

function makeTurndown(): TurndownService {
  const td = new TurndownService({ headingStyle: "atx", codeBlockStyle: "fenced", bulletListMarker: "-" });
  td.remove(["script", "style", "noscript"]);
  td.addRule("tablecell", { filter: ["th", "td"], replacement: (content) => `${content.replace(/\s*\n+\s*/g, " ").trim()} | ` });
  td.addRule("tablerow", { filter: "tr", replacement: (content) => `\n${content.replace(/\s*\|\s*$/, "")}\n` });
  return td;
}

function toIso(v: string | null | undefined): string | null {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function normalizeMarkdown(md: string): string {
  return md.replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function hashText(markdown: string): string {
  const t = markdown.normalize("NFC").replace(/\s+/g, " ").trim();
  return `sha256:${createHash("sha256").update(t).digest("hex")}`;
}

function plainLength(md: string): number {
  return md.replace(/[#>*_`\-|\s]/g, "").length;
}

export interface ExtractOptions {
  /** Mempertahankan alamat tautan dan gambar di markdown. Bawaan: true. Mengubah tautan jadi teks menghemat sekitar 46% token pada korpus uji, tetapi gagal aturan keputusan (kalah 1 pertanyaan pada set baru, anggaran 1000); ditunda ke v1.1. */
  keepLinks?: boolean;
  langFallback?: string;
  /** Hanya untuk pengukuran: dipanggil dengan nama tahap dan lama (ms). */
  onPhase?: (name: string, ms: number) => void;
}

export function extractPage(html: string, opts: ExtractOptions = {}): Extracted | null {
  const htmlLangFallback = opts.langFallback;
  let tP = performance.now();
  const fase = (nama: string): void => { const n = performance.now(); opts.onPhase?.(nama, Math.round(n - tP)); tP = n; };
  const { document } = parseHTML(html);
  fase("parse_html");
  if (!document.documentElement) return null;

  // Metadata dibaca sebelum DOM dibersihkan.
  const meta = (sel: string): string | null => document.querySelector(sel)?.getAttribute("content") ?? null;
  let published = toIso(meta("meta[property='article:published_time']") ?? meta("meta[name='date']") ?? meta("meta[itemprop='datePublished']"));
  if (!published) {
    for (const s of document.querySelectorAll("script[type='application/ld+json']")) {
      const m = /"datePublished"\s*:\s*"([^"]+)"/.exec(s.textContent ?? "");
      if (m) { published = toIso(m[1]); if (published) break; }
    }
  }
  if (!published) published = toIso(document.querySelector("time[datetime]")?.getAttribute("datetime"));
  const htmlLang = (document.documentElement.getAttribute("lang") ?? htmlLangFallback ?? "").toLowerCase().split(/[-_]/)[0] ?? "";
  const docTitle = document.querySelector("title")?.textContent?.trim() || null;

  fase("metadata");
  for (const el of [...document.querySelectorAll(JUNK)]) el.remove();
  fase("bersihkan");
  const bodyHtml = document.body?.innerHTML ?? "";

  const td = makeTurndown();
  let markdown = "";
  let title = docTitle;
  try {
    const art = new Readability(document as unknown as Document).parse();
    if (art?.content) {
      markdown = normalizeMarkdown(td.turndown(art.content));
      title = art.title?.trim() || title;
    }
  } catch { /* lanjut ke cadangan */ }
  fase("readability_turndown");

  if (plainLength(markdown) < 200 && bodyHtml) {
    const { document: d2 } = parseHTML(`<html><body>${bodyHtml}</body></html>`);
    for (const sel of ["main", "article", "body"]) {
      const node = d2.querySelector(sel);
      if (!node) continue;
      const alt = normalizeMarkdown(td.turndown(node.innerHTML));
      if (plainLength(alt) > plainLength(markdown)) markdown = alt;
      if (plainLength(markdown) >= 200) break;
    }
  }
  fase("cadangan");
  if (opts.keepLinks === false) markdown = normalizeMarkdown(linksToText(markdown));
  if (plainLength(markdown) < 40) return null;

  const lang = /^[a-z]{2,3}$/.test(htmlLang) ? htmlLang : detectLanguage(markdown);
  fase("bahasa");
  const out = { title, published, language: lang, markdown, contentHash: hashText(markdown) };
  fase("hash");
  return out;
}
