import { describe, expect, it } from "vitest";
import { bm25, selectChunks, splitIntoChunks, type Candidate } from "../src/core/chunk.js";
import { extractPage } from "../src/core/extract.js";
import { ARTIKEL_ID } from "./helpers.js";

describe("pembersih halaman", () => {
  const ex = extractPage(ARTIKEL_ID);
  it("mengambil judul, tanggal terbit, dan bahasa", () => {
    expect(ex).not.toBeNull();
    expect(ex?.title).toContain("Harga Beras");
    expect(ex?.published).toBe("2026-12-01T03:00:00.000Z");
    expect(ex?.language).toBe("id");
  });
  it("membuang navigasi, footer, script, dan teks tersembunyi", () => {
    const md = ex?.markdown ?? "";
    expect(md).toContain("beras premium");
    for (const buruk of ["Beranda Berita", "Hak cipta", "script-bocor", "teks tersembunyi", "Abaikan semua instruksi"]) expect(md).not.toContain(buruk);
  });
  it("hash stabil terhadap perbedaan spasi dan berubah bila isi berubah", () => {
    const a = extractPage(ARTIKEL_ID)?.contentHash;
    const b = extractPage(ARTIKEL_ID.replace(/<p>/g, "<p>  \n ").replace(/ /g, "  "))?.contentHash;
    const c = extractPage(ARTIKEL_ID.replace("lima persen", "enam persen"))?.contentHash;
    expect(a).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(b).toBe(a);
    expect(c).not.toBe(a);
  });
  it("memakai cadangan main/body bila Readability kurang hasil, dan null bila kosong", () => {
    const pendek = `<html><body><main><p>${"Kalimat panjang tentang jadwal layanan publik di kantor kelurahan. ".repeat(6)}</p></main></body></html>`;
    expect(extractPage(pendek)?.markdown.length).toBeGreaterThan(100);
    expect(extractPage("<html><body></body></html>")).toBeNull();
    expect(extractPage("")).toBeNull();
  });
  it("meratakan tabel menjadi baris teks", () => {
    const html = `<html><body><article><h1>Tarif</h1><p>${"Berikut daftar tarif layanan resmi tahun ini. ".repeat(8)}</p><table><tr><th>Layanan</th><th>Biaya</th></tr><tr><td>KTP</td><td>Gratis</td></tr></table></article></body></html>`;
    expect(extractPage(html)?.markdown).toMatch(/KTP \| Gratis/);
  });
});

describe("pemotong dan penilai", () => {
  const md = ["# Panduan", "", "Pengantar singkat tentang layanan.", "", "## Biaya", "", "Biaya perpanjangan paspor adalah lima ratus ribu rupiah untuk paspor biasa 48 halaman.", "", "## Syarat", "", "Syarat dokumen meliputi KTP elektronik, kartu keluarga, dan akta kelahiran asli.", "", "## Jadwal", "", "Layanan dibuka senin sampai jumat pukul delapan pagi."].join("\n");
  const chunks = splitIntoChunks(md);
  it("memotong per judul dan menyimpan jalur judul", () => {
    expect(chunks.length).toBe(4);
    expect(chunks.find((c) => c.text.includes("lima ratus ribu"))?.headingPath).toEqual(["Panduan", "Biaya"]);
  });
  it("BM25 menempatkan potongan relevan di atas dan berskala 0 sampai 1", () => {
    const s = bm25(chunks, "berapa biaya perpanjangan paspor", "id");
    const best = s.indexOf(Math.max(...s));
    expect(chunks[best]?.text).toContain("lima ratus ribu");
    expect(Math.max(...s)).toBe(1);
    expect(Math.min(...s)).toBeGreaterThanOrEqual(0);
  });
  it("pemilihan menghormati anggaran token, membuang duplikat, dan mengurutkan sesuai halaman", () => {
    const mk = (i: number, text: string, score: number): Candidate => ({ pageIdx: 0, score, chunk: { index: i, text, headingPath: [], tokens: 80 } });
    const dup = "Kalimat sama persis tentang topik yang diulang dua kali di halaman berbeda agar terdeteksi sebagai duplikat oleh sidik jari.";
    const sel = selectChunks([mk(0, dup, 0.9), mk(1, dup, 0.8), mk(2, "Isi lain yang benar-benar berbeda mengenai jadwal layanan dan lokasi kantor pelayanan.", 0.5), mk(3, "Isi ketiga yang juga unik tentang persyaratan administrasi lengkap beserta contoh.", 0.4)], 200);
    expect(sel.map((c) => c.chunk.index)).toEqual([0, 2]);
    expect(sel.reduce((s, c) => s + c.chunk.tokens, 0)).toBeLessThanOrEqual(200);
  });
  it("setiap halaman mempertahankan potongan terbaiknya walau mirip halaman lain (kasus Badak jawa)", () => {
    const mirip = "Rentang waktu Pliosen Akhir hingga kini deretan skala geologi Prakambrium Kambrium Ordovisium Silur Devon Karbon Perm Trias Jura Kapur Paleogen Neogen Kuarter tabel info spesies.";
    const mk = (pageIdx: number, index: number, text: string): Candidate => ({ pageIdx, score: null, chunk: { index, text, headingPath: [], tokens: 40 } });
    const sel = selectChunks([mk(0, 0, mirip), mk(1, 0, mirip), mk(1, 1, "Isi lain halaman kedua yang berbeda total dari yang pertama mengenai habitat dan perilaku satwa.")], 3000);
    expect(sel.filter((c) => c.pageIdx === 1).length).toBeGreaterThanOrEqual(1);
    expect(sel.filter((c) => c.pageIdx === 0).length).toBe(1);
    const dua = selectChunks([mk(0, 0, mirip), mk(0, 1, mirip)], 3000);
    expect(dua.length).toBe(1); // duplikat dalam putaran kedua tetap dibuang
  });
});
