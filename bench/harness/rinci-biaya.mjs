// Diagnosa ekor biaya: membaca berkas hasil biaya (tanpa run baru).
//   node bench/harness/rinci-biaya.mjs                     berkas terbaru di bench/hasil/
//   node bench/harness/rinci-biaya.mjs --berkas=NAMA.json
// Bila APIFY_TOKEN ada, alasan halaman gagal ikut diambil dari dataset (maks 12 run).
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const HASIL = process.env.HASIL_DIR ?? fileURLToPath(new URL("../hasil/", import.meta.url));
const API = process.env.APIFY_API_BASE ?? "https://api.apify.com";
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
const nama = arg("berkas", "") || readdirSync(HASIL).filter((f) => /^biaya-.*\.json$/.test(f)).sort().pop();
if (!nama) { console.error("Tidak ada berkas biaya-*.json di bench/hasil/"); process.exit(2); }
const d = JSON.parse(readFileSync(join(HASIL, nama), "utf8"));
const run = d.run.filter((r) => r.status === "SUCCEEDED");
const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const f = (x, n = 2) => (x === null || x === undefined ? "-" : Number(x).toFixed(n));
const baris = (r) => `${r.skenario}#${r.i}`.padEnd(7) + ` durasi ${f(r.durasi_s, 1).padStart(5)} s | di dalam Actor ${f(r.elapsed_ms / 1000, 1).padStart(5)} s | selisih platform ${f(r.durasi_s - r.elapsed_ms / 1000, 1).padStart(5)} s | halaman ok ${r.ok}/${r.diminta} | memori ${String(r.mem_max_mb).padStart(3)} MB | ${f(r.usd, 5)} USD | ${r.stopped ?? "-"}`;
console.log(`Berkas: ${nama} | run sukses ${run.length} dari ${d.run.length}`);

const selisih = run.filter((r) => typeof r.elapsed_ms === "number").map((r) => r.durasi_s - r.elapsed_ms / 1000);
console.log(`\nSelisih durasi platform - di dalam Actor (penyalaan kontainer dan penutupan): median ${f(median(selisih), 2)} s, maksimum ${f(Math.max(...selisih), 2)} s`);
for (const batas of [5, 10, 20]) console.log(`Run dengan durasi > ${batas} s: ${run.filter((r) => r.durasi_s > batas).length} dari ${run.length}`);

console.log("\n10 run terlama:");
for (const r of [...run].sort((a, b) => b.durasi_s - a.durasi_s).slice(0, 10)) console.log("  " + baris(r));
console.log("\n5 run dengan memori tertinggi:");
for (const r of [...run].sort((a, b) => b.mem_max_mb - a.mem_max_mb).slice(0, 5)) console.log("  " + baris(r));
console.log("\n5 run termahal dan rincian biaya (usageUsd):");
for (const r of [...run].sort((a, b) => (b.usd ?? 0) - (a.usd ?? 0)).slice(0, 5)) console.log("  " + baris(r) + "\n     rincian: " + JSON.stringify(r.usd_rincian ?? null));

const berfase = run.filter((r) => r.fase);
if (berfase.length) {
  console.log("\nRincian tahap (pelacak waktu), 6 run terlama. ms = jam dinding, cpu = waktu CPU proses pada tahap itu:");
  for (const r of [...berfase].sort((a, b) => b.fase.total_ms - a.fase.total_ms).slice(0, 6)) {
    console.log(`  ${r.skenario}#${r.i} total ${r.fase.total_ms} ms | robots ${JSON.stringify(r.fase.robots_ms)} | tutup ${r.fase.tutup_ms}`);
    for (const f of r.fase.fetch) console.log(`     ambil  ms=${f.ms} header=${f.hdr} isi=${f.body} cpu=${f.cpu} | ${f.kb} KB (Content-Length ${f.cl_kb} KB, enc=${f.enc || "-"})`);
    for (const u of r.fase.uraikan) console.log(`     uraikan ms=${u.ms} cpu=${u.cpu} antre=${u.antre} | ${Object.entries(u).filter(([k]) => !["ms", "cpu", "antre", "url"].includes(k)).map(([k, v]) => `${k}=${v}`).join(" ")} | ${u.url}`);
  }
}
const urutan = d.run.map((r, k) => ({ ...r, k }));
const lambat = urutan.filter((r) => r.status === "SUCCEEDED" && r.durasi_s > 10).map((r) => r.k);
console.log(`\nPosisi run lambat (> 10 s) dalam urutan eksekusi keseluruhan 0..${d.run.length - 1}: ${lambat.join(", ") || "tidak ada"}`);

const kurang = run.filter((r) => r.ok !== undefined && r.ok < r.diminta);
console.log(`\nRun dengan halaman gagal: ${kurang.length} (total halaman hilang ${kurang.reduce((s, r) => s + (r.diminta - r.ok), 0)})`);
const TOKEN = process.env.APIFY_TOKEN;
if (kurang.length && !TOKEN) console.log("  (isi APIFY_TOKEN untuk melihat alasan tiap halaman gagal)");
if (kurang.length && TOKEN) {
  const alasan = {};
  for (const r of kurang.slice(0, 12)) {
    try {
      const res = await fetch(`${API}/v2/datasets/${r.datasetId}/items?limit=1`, { headers: { authorization: `Bearer ${TOKEN}` } });
      const item = (await res.json())[0];
      for (const p of item?.results ?? []) if (p.status !== "ok") { const k = `${p.status} ${p.error_code ?? ""}`.trim(); (alasan[k] ??= []).push(`${r.skenario}#${r.i} ${new URL(p.url).hostname}${new URL(p.url).pathname.slice(0, 40)}`); }
    } catch (e) { console.log(`  gagal membaca dataset ${r.skenario}#${r.i}: ${String(e.message).slice(0, 60)}`); }
  }
  for (const [k, v] of Object.entries(alasan)) console.log(`  ${k}: ${v.length} halaman, contoh: ${v.slice(0, 3).join("; ")}`);
}
