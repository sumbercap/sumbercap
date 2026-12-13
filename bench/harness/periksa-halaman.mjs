// Memeriksa halaman korpus satu per satu: waktu penguraian, jumlah potongan, dan halaman tanpa potongan.
//   node bench/harness/periksa-halaman.mjs                       semua halaman, 10 terlambat dan semua yang nol potongan
//   node bench/harness/periksa-halaman.mjs --id=id-badak-jawa    rincian satu atau beberapa halaman
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { extractPage, splitIntoChunks } from "../../packages/sumbercap/dist/core/index.js";

const KORPUS = process.env.KORPUS_DIR ?? fileURLToPath(new URL("../corpus/", import.meta.url));
const SNAP = join(KORPUS, "snapshot");
const ids = (process.argv.find((a) => a.startsWith("--id=")) ?? "--id=").slice(5).split(",").filter(Boolean);
const daftar = JSON.parse(readFileSync(join(KORPUS, "urls.json"), "utf8")).halaman;
const manifest = JSON.parse(readFileSync(join(SNAP, "manifest.json"), "utf8"));
const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

const hasil = [];
const adaFile = (h) => manifest[h.id]?.status === "ok" && existsSync(join(SNAP, `${h.id}.html`));
const pertama = daftar.find(adaFile);
if (pertama) extractPage(readFileSync(join(SNAP, `${pertama.id}.html`), "utf8"), { keepLinks: true }); // pemanasan
for (const h of daftar.filter(adaFile)) {
  const html = readFileSync(join(SNAP, `${h.id}.html`), "utf8");
  const t0 = performance.now();
  const ex = extractPage(html);
  const t1 = performance.now();
  const chunks = ex ? splitIntoChunks(ex.markdown) : [];
  const t2 = performance.now();
  const penuh = ex ? splitIntoChunks(ex.markdown, { dropReferenceSections: false }) : [];
  hasil.push({ id: h.id, htmlKB: Math.round(html.length / 1024), ekstraksiMs: Math.round(t1 - t0), potongMs: Math.round(t2 - t1), totalMs: Math.round(t2 - t0), mdKarakter: ex?.markdown.length ?? 0, potongan: chunks.length, dibuangRujukan: penuh.length - chunks.length, token: chunks.reduce((s, c) => s + c.tokens, 0), md: ex?.markdown ?? "", ex: Boolean(ex) });
}
const f = (r) => `${r.id.padEnd(34)} HTML ${String(r.htmlKB).padStart(5)} KB | ekstraksi ${String(r.ekstraksiMs).padStart(5)} ms | pemotongan ${String(r.potongMs).padStart(5)} ms | total ${String(r.totalMs).padStart(5)} ms | md ${String(r.mdKarakter).padStart(7)} kar | ${String(r.potongan).padStart(3)} potongan (${r.dibuangRujukan} dibuang sbg rujukan) | ${r.token} token`;
console.log(`Halaman diperiksa: ${hasil.length} | median total ${median(hasil.map((r) => r.totalMs))} ms | maksimum ${Math.max(...hasil.map((r) => r.totalMs))} ms | jumlah semua ${Math.round(hasil.reduce((s, r) => s + r.totalMs, 0) / 1000)} s`);
console.log("\n10 halaman paling lama diurai (di Codespace, inti penuh). Di Apify 512 MB (seperdelapan inti) waktunya kira-kira 8 kali lipat:");
for (const r of [...hasil].sort((a, b) => b.totalMs - a.totalMs).slice(0, 10)) console.log("  " + f(r));
const nol = hasil.filter((r) => r.potongan === 0);
console.log(`\nHalaman dengan nol potongan: ${nol.length}`);
for (const r of nol) console.log("  " + f(r));
for (const id of ids) {
  const r = hasil.find((x) => x.id === id);
  if (!r) { console.log(`\n### ${id}: tidak ada atau belum diunduh`); continue; }
  console.log(`\n### Rincian ${id}\n  ${f(r)}\n  ekstraksi berhasil: ${r.ex}`);
  const judul = [...r.md.matchAll(/^(#{1,6}) (.*)$/gm)].map((m) => `${m[1]} ${m[2].slice(0, 60)}`);
  console.log(`  judul di markdown (${judul.length}): ${judul.slice(0, 12).join(" | ") || "(tidak ada judul)"}`);
  console.log(`  200 karakter pertama: ${JSON.stringify(r.md.slice(0, 200))}`);
}
