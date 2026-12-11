// Mengukur pembersih dan pemilih potongan pada snapshot korpus (tanpa jaringan).
// Pemakaian: npm run korpus:ukur
//            npm run korpus:ukur -- --anggaran=500,1000,3000
//            npm run korpus:ukur -- --diagnosa=q01,q11      (rincian per pertanyaan, varian bawaan)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { bm25, countTokens, extractPage, linksToText, selectChunks, splitIntoChunks, stopwordsFor, stripLinks, tokenize } from "../../packages/sumbercap/dist/core/index.js";

const KORPUS = process.env.KORPUS_DIR ?? fileURLToPath(new URL("../corpus/", import.meta.url));
const HASIL = process.env.HASIL_DIR ?? fileURLToPath(new URL("../hasil/", import.meta.url));
const SNAP = join(KORPUS, "snapshot");
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
const anggaran = arg("anggaran", "500,1000,3000").split(",").map(Number);
const diagnosa = arg("diagnosa", "").split(",").filter(Boolean);
const berkasTanya = arg("pertanyaan", "questions");

const AWAL = { cleanHeadings: false, dropReferenceSections: false };
const BERSIH = { cleanHeadings: true, dropReferenceSections: false };
const BUANG = { cleanHeadings: true, dropReferenceSections: true };
const bersihkanTautan = linksToText;
const BM = { stripLinks: true, stem: true };
const VARIAN = [
  { nama: "V0 dasar (perilaku lama)", chunk: AWAL, bm25: { stripLinks: false, stem: false } },
  { nama: "V1 + judul bersih", chunk: BERSIH, bm25: { stripLinks: false, stem: false } },
  { nama: "V2 + buang bagian rujukan", chunk: BUANG, bm25: { stripLinks: false, stem: false } },
  { nama: "V3 + URL tautan tidak dinilai (bawaan kode)", chunk: BUANG, bm25: { stripLinks: true, stem: false } },
  { nama: "V4 + stemming ringan (tidak dipakai: gagal aturan 1)", chunk: BUANG, bm25: BM },
  { nama: "V5 ablasi: V4 tanpa buang rujukan", chunk: BERSIH, bm25: BM },
  { nama: "V6 percobaan: V4 + tautan jadi teks di keluaran", chunk: BUANG, bm25: BM, pra: bersihkanTautan },
  { nama: "V7 V3 + tautan jadi teks (ditunda ke v1.1: gagal aturan)", chunk: BUANG, bm25: { stripLinks: true, stem: false }, pra: bersihkanTautan },
];
const BAWAAN = VARIAN[3];

const daftar = JSON.parse(readFileSync(join(KORPUS, "urls.json"), "utf8")).halaman;
const tanya = JSON.parse(readFileSync(join(KORPUS, `${berkasTanya}.json`), "utf8")).pertanyaan;
const manifest = existsSync(join(SNAP, "manifest.json")) ? JSON.parse(readFileSync(join(SNAP, "manifest.json"), "utf8")) : {};
const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };
const norm = (s) => s.normalize("NFC").replace(/[\\`*_]/g, "").replace(/\s+/g, " ").toLowerCase();
const jml = (c) => c.reduce((x, k) => x + k.tokens, 0);

// 1. Ekstraksi per halaman (sekali)
const halaman = new Map();
for (const h of daftar) {
  const file = join(SNAP, `${h.id}.html`);
  if (manifest[h.id]?.status !== "ok" || !existsSync(file)) { halaman.set(h.id, { ...h, status: "belum_diambil" }); continue; }
  const html = readFileSync(file, "utf8");
  const t0 = performance.now();
  const ex = extractPage(html, { keepLinks: true });
  const ms = Math.round(performance.now() - t0);
  halaman.set(h.id, { ...h, status: ex ? "ok" : "ekstraksi_kosong", markdown: ex?.markdown ?? "", ms, bahasaTerdeteksi: ex?.language ?? null, cache: new Map() });
}
const chunksOf = (h, o, pra) => { const k = JSON.stringify(o) + (pra ? "|pra" : ""); if (!h.cache.has(k)) h.cache.set(k, splitIntoChunks(pra ? pra(h.markdown) : h.markdown, o)); return h.cache.get(k); };
for (const h of halaman.values()) {
  if (h.status !== "ok") continue;
  h.tokenPenuh = jml(chunksOf(h, BERSIH));
  h.tokenTanpaRujukan = jml(chunksOf(h, BUANG));
  h.persenRujukan = h.tokenPenuh ? Math.round(((h.tokenPenuh - h.tokenTanpaRujukan) / h.tokenPenuh) * 100) : 0;
  h.persenTautan = h.tokenPenuh ? Math.round((1 - countTokens(stripLinks(h.markdown)) / countTokens(h.markdown)) * 100) : 0;
}
const perBahasa = {};
for (const b of ["id", "en"]) {
  const ok = [...halaman.values()].filter((h) => h.bahasa === b && h.status === "ok");
  perBahasa[b] = {
    halaman: [...halaman.values()].filter((h) => h.bahasa === b).length,
    diambil: [...halaman.values()].filter((h) => h.bahasa === b && h.status !== "belum_diambil").length,
    ekstraksi_ok: ok.length, median_token_halaman: median(ok.map((h) => h.tokenPenuh)), median_token_tanpa_rujukan: median(ok.map((h) => h.tokenTanpaRujukan)),
    median_ms: median(ok.map((h) => h.ms)), bahasa_terdeteksi_cocok: ok.filter((h) => h.bahasaTerdeteksi === b).length,
    median_persen_rujukan: median(ok.map((h) => h.persenRujukan)), halaman_rujukan_lebih_20persen: ok.filter((h) => h.persenRujukan > 20).length,
    median_persen_token_url_tautan: median(ok.map((h) => h.persenTautan)),
  };
}

// 2. Validitas pertanyaan (terhadap halaman penuh, tidak bergantung varian)
const status = new Map();
for (const q of tanya) {
  const hs = q.halaman.map((id) => halaman.get(id));
  if (hs.some((h) => !h || h.status !== "ok")) { status.set(q.id, { status: "halaman_tidak_tersedia" }); continue; }
  const penuh = norm(hs.map((h) => h.markdown).join("\n"));
  const hilang = q.harus_memuat.filter((f) => !penuh.includes(norm(f)));
  status.set(q.id, hilang.length ? { status: "tidak_valid", fakta_hilang: hilang } : { status: "valid" });
}

// 3. Jalankan tiap varian
function jalankan(v) {
  const hasil = [];
  for (const q of tanya) {
    const st = status.get(q.id);
    if (st.status !== "valid") { hasil.push({ id: q.id, bahasa: q.bahasa, ...st }); continue; }
    const hs = q.halaman.map((id) => halaman.get(id));
    const semua = hs.flatMap((h, pageIdx) => chunksOf(h, v.chunk, v.pra).map((chunk) => ({ pageIdx, chunk })));
    const skor = bm25(semua.map((x) => x.chunk), q.pertanyaan, "auto", v.bm25);
    const cands = semua.map((x, k) => ({ ...x, score: skor[k] ?? 0 }));
    const per = {};
    for (const b of anggaran) {
      const dipilih = selectChunks(cands, b);
      const teks = norm(dipilih.map((c) => c.chunk.text).join("\n"));
      per[b] = { kena: q.harus_memuat.every((f) => teks.includes(norm(f))), token: jml(dipilih.map((c) => c.chunk)) };
    }
    hasil.push({ id: q.id, bahasa: q.bahasa, status: "valid", per_anggaran: per });
  }
  return hasil;
}
const ringkas = (hasil, b, bhs) => { const v = hasil.filter((r) => r.status === "valid" && (bhs === "semua" || r.bahasa === bhs)); return v.length ? `${v.filter((r) => r.per_anggaran[b].kena).length}/${v.length}` : "0/0"; };
const semuaVarian = VARIAN.map((v) => ({ nama: v.nama, hasil: jalankan(v) }));

// 4. Cetak
console.log("## Ekstraksi halaman\n\n| Bahasa | Halaman | Diambil | Ekstraksi OK | Median token | Median token tanpa rujukan | Median ms | Bahasa cocok |\n|---|---|---|---|---|---|---|---|");
for (const [b, v] of Object.entries(perBahasa)) console.log(`| ${b} | ${v.halaman} | ${v.diambil} | ${v.ekstraksi_ok} | ${v.median_token_halaman ?? "-"} | ${v.median_token_tanpa_rujukan ?? "-"} | ${v.median_ms ?? "-"} | ${v.bahasa_terdeteksi_cocok} |`);
console.log("\nToken di bagian rujukan (Referensi, Pranala luar, References, dst.) dan URL tautan:");
for (const [b, v] of Object.entries(perBahasa)) console.log(`  ${b}: rujukan median ${v.median_persen_rujukan ?? "-"}% (${v.halaman_rujukan_lebih_20persen} halaman > 20%); URL tautan median ${v.median_persen_token_url_tautan ?? "-"}% dari token`);
const n = (s) => [...status.values()].filter((x) => x.status === s).length;
console.log(`\n## Pertanyaan\n\nvalid ${n("valid")} | tidak_valid ${n("tidak_valid")} | halaman_tidak_tersedia ${n("halaman_tidak_tersedia")} (dari ${tanya.length})`);
console.log("\nRecall varian bawaan kode (V3; halaman acuan sudah benar):\n\n| Anggaran token | id | en | semua |\n|---|---|---|---|");
const bw = semuaVarian[3].hasil;
for (const b of anggaran) console.log(`| ${b} | ${ringkas(bw, b, "id")} | ${ringkas(bw, b, "en")} | ${ringkas(bw, b, "semua")} |`);
console.log("\nPerbandingan varian (semua pertanyaan valid):\n\n| Varian | " + anggaran.join(" | ") + " |\n|---|" + anggaran.map(() => "---").join("|") + "|");
for (const sv of semuaVarian) console.log(`| ${sv.nama} | ${anggaran.map((b) => ringkas(sv.hasil, b, "semua")).join(" | ")} |`);
const tokV7 = median([...halaman.values()].filter((h) => h.status === "ok").map((h) => jml(chunksOf(h, BUANG, bersihkanTautan))));
const tokV3 = median([...halaman.values()].filter((h) => h.status === "ok").map((h) => h.tokenTanpaRujukan));
console.log(`\nMedian token halaman: V3 ${tokV3} -> V7 ${tokV7} (tautan jadi teks hemat ${Math.round((1 - tokV7 / tokV3) * 100)}%)`);
for (const r of bw.filter((x) => x.status !== "valid")) console.log(`  ! ${r.id} ${r.status} ${r.fakta_hilang ? JSON.stringify(r.fakta_hilang) : ""}`);
const maks = anggaran[anggaran.length - 1];
const meleset = (hasil) => hasil.filter((r) => r.status === "valid" && !r.per_anggaran[maks].kena).map((r) => r.id);
console.log(`\nMeleset pada anggaran ${maks}: ` + semuaVarian.map((sv) => `${sv.nama.split(" ")[0]}=[${meleset(sv.hasil).join(",")}]`).join(" "));

// 5. Diagnosa per pertanyaan (varian bawaan)
for (const id of diagnosa) {
  const q = tanya.find((x) => x.id === id);
  if (!q) { console.log(`\n### Diagnosa ${id}: tidak ada pertanyaan dengan id itu`); continue; }
  const hs = q.halaman.map((hid) => halaman.get(hid));
  if (hs.some((h) => !h || h.status !== "ok")) { console.log(`\n### Diagnosa ${id}: halaman tidak tersedia`); continue; }
  const semua = hs.flatMap((h, pageIdx) => chunksOf(h, BAWAAN.chunk, BAWAAN.pra).map((chunk) => ({ pageIdx, chunk })));
  const skor = bm25(semua.map((x) => x.chunk), q.pertanyaan, "auto", BAWAAN.bm25);
  const urut = semua.map((x, k) => ({ ...x, s: skor[k] ?? 0 })).sort((a, b) => b.s - a.s || a.chunk.index - b.chunk.index);
  const stop = stopwordsFor("auto");
  console.log(`\n### Diagnosa ${id}: ${q.pertanyaan}`);
  console.log(`halaman ${q.halaman.join(", ")}: ${semua.length} potongan, ${jml(semua.map((x) => x.chunk))} token`);
  console.log(`istilah query yang dipakai: ${[...new Set(tokenize(q.pertanyaan).filter((w) => w.length > 1 && !stop.has(w)))].join(", ")}`);
  for (const f of q.harus_memuat) {
    const adaDi = urut.map((x, r) => ({ r: r + 1, x })).filter(({ x }) => norm(x.chunk.text).includes(norm(f)));
    console.log(`fakta "${f}": ada di ${adaDi.length} potongan` + adaDi.slice(0, 3).map(({ r, x }) => `\n   peringkat ${r} dari ${urut.length} | skor ${x.s} | ${x.chunk.tokens} token | judul: ${x.chunk.headingPath.join(" / ") || "(awal)"}`).join(""));
  }
  let kum = 0;
  console.log("10 potongan teratas menurut skor:");
  urut.slice(0, 10).forEach((x, i) => { kum += x.chunk.tokens; const mem = q.harus_memuat.filter((f) => norm(x.chunk.text).includes(norm(f))).length; console.log(`   ${i + 1}. skor ${x.s} | ${x.chunk.tokens} token (kumulatif ${kum}) | memuat ${mem}/${q.harus_memuat.length} fakta | ${x.chunk.headingPath.join(" / ") || "(awal)"}`); });
}
mkdirSync(HASIL, { recursive: true });
const tgl = new Date().toISOString().slice(0, 10);
writeFileSync(join(HASIL, `korpus-${tgl}-${berkasTanya}.json`), JSON.stringify({ tanggal: tgl, anggaran, perBahasa, varian: semuaVarian.map((sv) => ({ nama: sv.nama, hasil: sv.hasil })) }, null, 1));
console.log(`\nDisimpan: bench/hasil/korpus-${tgl}-${berkasTanya}.json`);
