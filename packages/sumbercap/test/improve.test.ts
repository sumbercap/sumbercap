import { describe, expect, it } from "vitest";
import { bm25, cleanHeading, splitIntoChunks } from "../src/core/chunk.js";
import { extractPage } from "../src/core/extract.js";
import { guessLanguage, linksToText, stemEn, stemId, stripLinks } from "../src/core/text.js";

describe("judul bersih", () => {
  it("membuang markup tautan, escape, dan penanda sunting", () => {
    expect(cleanHeading("[2\\.](#section-2) [Specification](#name-specification)")).toBe("2. Specification");
    expect(cleanHeading("References[edit]")).toBe("References");
  });
  it("jalur judul potongan tidak lagi memuat alamat tautan", () => {
    const md = "## [2\\.](#section-2) [Specification](#name-specification)\n\n### [2.5.](#s) [Limits](#l)\n\nCrawlers must parse at least 500 kibibytes of the file as a limit for safety.";
    const c = splitIntoChunks(md);
    expect(c[0]?.headingPath).toEqual(["2. Specification", "2.5. Limits"]);
    expect(c[0]?.text).not.toContain("#section");
  });
  it("bisa dimatikan (perilaku lama)", () => {
    const c = splitIntoChunks("## [Limits](#l)\n\nIsi bagian yang cukup panjang untuk dijadikan satu potongan sendiri.", { cleanHeadings: false });
    expect(c[0]?.headingPath[0]).toContain("](#l)");
  });
});

describe("bagian rujukan", () => {
  const md = "# Judul\n\nIsi utama artikel yang penting dan cukup panjang untuk menjadi potongan.\n\n## References\n\nDaftar kutipan panjang yang tidak berisi jawaban apa pun.\n\n### Citations\n\nKutipan lain yang juga tidak relevan.\n\n## Sejarah\n\nBagian sejarah yang harus tetap ada dalam hasil karena bukan rujukan.";
  it("dibuang secara bawaan, termasuk anak judulnya, dan bagian sesudahnya tetap ada", () => {
    const t = splitIntoChunks(md).map((c) => c.text).join("\n");
    expect(t).toContain("Isi utama");
    expect(t).toContain("Bagian sejarah");
    expect(t).not.toContain("Daftar kutipan");
    expect(t).not.toContain("Kutipan lain");
  });
  it("dipertahankan bila dimatikan", () => {
    const t = splitIntoChunks(md, { dropReferenceSections: false }).map((c) => c.text).join("\n");
    expect(t).toContain("Daftar kutipan");
  });
  it("mengenali judul bernomor dan berbahasa Indonesia", () => {
    const t = splitIntoChunks("## 7. Referensi\n\nDaftar rujukan buku dan artikel yang tidak perlu ikut ke keluaran akhir.\n\n## Pranala luar\n\nTautan situs resmi yang juga tidak perlu ikut ke keluaran akhir pencarian.").length;
    expect(t).toBe(0);
  });
});

describe("stemming ringan dan penilaian", () => {
  it("menyamakan bentuk kata yang berkerabat (Indonesia)", () => {
    expect(stemId("memproklamasikan")).toBe(stemId("proklamasi"));
    expect(stemId("diproklamasikan")).toBe(stemId("proklamasi"));
    expect(stemId("kemerdekaan")).toBe(stemId("merdeka"));
    expect(stemId("ada")).toBe("ada");
  });
  it("menyamakan bentuk kata yang berkerabat (Inggris)", () => {
    expect(stemEn("parsing")).toBe(stemEn("parse"));
    expect(stemEn("robots")).toBe(stemEn("robot"));
    expect(stemEn("created")).toBe(stemEn("create"));
    expect(stemEn("is")).toBe("is");
  });
  it("menebak bahasa query", () => {
    expect(guessLanguage("siapa yang memproklamasikan kemerdekaan dan kapan")).toBe("id");
    expect(guessLanguage("what is the minimum size of the file")).toBe("en");
  });
  it("stemming membuat 'parse' menemukan 'parsing'; tanpa stemming tidak", () => {
    const mk = (text: string, index: number) => ({ index, text, headingPath: [], tokens: 20 });
    const chunks = [mk("The parsing limit is at least 500 kibibytes for every file.", 0), mk("A crawler fetches pages and follows links on websites.", 1)];
    expect(bm25(chunks, "how to parse", "en", { stem: false })[0]).toBe(0);
    expect(bm25(chunks, "how to parse", "en", { stem: true })[0]).toBeGreaterThan(0);
    expect(bm25(chunks, "how to parse", "en")[0]).toBe(0); // stemming mati secara bawaan
  });
  it("URL tautan tidak ikut dinilai bila stripLinks aktif", () => {
    expect(stripLinks('lihat [Jakarta](https://id.wikipedia.org/wiki/Jakarta "Jakarta") dan [Bali](https://x.org/b)')).toBe("lihat Jakarta dan Bali");
    expect(stripLinks("lihat [Python](https://en.wikipedia.org/wiki/Python_(programming_language) \"Python\") ya")).toBe("lihat Python ya");
    const mk = (text: string, index: number) => ({ index, text, headingPath: [], tokens: 20 });
    const chunks = [mk("[kota](https://contoh.org/wikipedia)", 0), mk("artikel tentang wikipedia", 1)];
    expect(bm25(chunks, "wikipedia", "id", { stripLinks: false })[0]).toBeGreaterThan(0);
    expect(bm25(chunks, "wikipedia", "id", { stripLinks: true })[0]).toBe(0);
  });
});

describe("tautan jadi teks", () => {
  it("mengubah tautan dan membuang gambar, tetapi tidak menyentuh blok kode", () => {
    const md = "Lihat [Jakarta](https://id.wikipedia.org/wiki/Jakarta) ![peta](https://x.org/p.png) dan kode `a[0](x)` serta:\n\n```js\nconst f = arr[i](arg);\n```\n\nTautan [dalam](https://x.org/a_(b)) selesai.";
    const out = linksToText(md);
    expect(out).toContain("Lihat Jakarta  dan kode `a[0](x)`");
    expect(out).toContain("arr[i](arg)");
    expect(out).toContain("Tautan dalam selesai.");
    expect(out).not.toContain("https://");
  });
  it("extractPage mempertahankan tautan secara bawaan dan bisa mengubahnya jadi teks", () => {
    const html = `<html><body><article><h1>Judul</h1><p>${"Kalimat panjang tentang kota yang ramai dan padat penduduk di pulau. ".repeat(6)}Baca <a href="https://contoh.org/halaman-lain">halaman lain</a> untuk rincian.</p></article></body></html>`;
    expect(extractPage(html)?.markdown).toContain("https://contoh.org/halaman-lain");
    expect(extractPage(html, { keepLinks: false })?.markdown).toContain("Baca halaman lain untuk rincian.");
    expect(extractPage(html, { keepLinks: false })?.markdown).not.toContain("contoh.org");
  });
});
