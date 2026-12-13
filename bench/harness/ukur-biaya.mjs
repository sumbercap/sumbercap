// G5: mengukur biaya platform Apify per run (empat skenario, bawaan 50 run per skenario).
// Butuh variabel lingkungan APIFY_TOKEN. Token tidak pernah dicetak atau disimpan.
//   npm run biaya:ukur -- --run=3                    uji kecil (12 run)
//   npm run biaya:ukur                               penuh (200 run)
//   npm run biaya:ukur -- --skenario=en5 --run=50    satu skenario saja
// Bisa dilanjutkan: run yang sudah tercatat di berkas keluaran dilewati.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
const TOKEN = process.env.APIFY_TOKEN;
if (!TOKEN) { console.error("APIFY_TOKEN belum diisi. Lihat langkah di panduan."); process.exit(2); }
const API = process.env.APIFY_API_BASE ?? "https://api.apify.com";
const AKTOR = arg("aktor", "steven_oktavian~sumbercap");
const N = Number(arg("run", "50"));
const MEMORI = Number(arg("memori", "512"));
const JEDA_MS = Number(arg("jeda", "1500"));
const PILIH = arg("skenario", "id3,id5,en3,en5").split(",");
const KORPUS = process.env.KORPUS_DIR ?? fileURLToPath(new URL("../corpus/", import.meta.url));
const HASIL = process.env.HASIL_DIR ?? fileURLToPath(new URL("../hasil/", import.meta.url));
const tgl = new Date().toISOString().slice(0, 10);
const BERKAS = join(HASIL, arg("keluaran", `biaya-${tgl}-m${MEMORI}.json`));

const daftar = JSON.parse(readFileSync(join(KORPUS, "urls.json"), "utf8")).halaman;
const kolam = { id: daftar.filter((h) => h.bahasa === "id").map((h) => h.url), en: daftar.filter((h) => h.bahasa === "en").map((h) => h.url) };
const BERAT = ["id-indonesia", "id-kopi", "id-jakarta", "id-soeharto", "en-mount-everest", "en-roman-empire", "en-amazon-river", "en-climate-change"];
kolam.berat = BERAT.map((id) => daftar.find((h) => h.id === id)?.url).filter(Boolean);
const TRACE = process.argv.includes("--trace");
kolam.badak = ["id-orangutan", "id-harimau-sumatera", "id-badak-jawa"].map((id) => daftar.find((h) => h.id === id)?.url).filter(Boolean);
const SKENARIO = { id3: ["id", 3], id5: ["id", 5], en3: ["en", 3], en5: ["en", 5], berat3: ["berat", 3], badak3: ["badak", 3] };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const p95 = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.max(0, Math.ceil(0.95 * s.length) - 1)]; };
const fmt = (x, d = 5) => (x === null || x === undefined || Number.isNaN(x) ? "-" : Number(x).toFixed(d));

async function api(path, opts = {}) {
  for (let i = 0; i < 3; i++) {
    const r = await fetch(`${API}${path}`, { ...opts, headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json", ...(opts.headers ?? {}) } });
    if (r.ok) return r.json();
    if (r.status >= 500 || r.status === 429) { await sleep(1000 * (i + 1)); continue; }
    throw new Error(`HTTP ${r.status} untuk ${path.split("?")[0]}`);
  }
  throw new Error(`Gagal berulang untuk ${path.split("?")[0]}`);
}

function ringkasFase(tr) {
  const by = (ev) => tr.filter((e) => e.ev === ev);
  return {
    total_ms: tr.at(-1)?.t ?? null,
    robots_ms: by("robots").map((e) => e.ms),
    fetch: by("fetch").map((e) => ({ ms: e.ms, hdr: e.hdr_ms, body: e.body_ms, cpu: e.cpu_ms, kb: Math.round((e.bytes ?? 0) / 1024), cl_kb: e.cl ? Math.round(e.cl / 1024) : null, enc: e.enc })),
    uraikan: by("uraikan").map((e) => ({ ms: e.ms, cpu: e.cpu_ms, antre: e.antre_ms, ...e.rinci, url: String(e.url ?? "").slice(-28) })),
    tutup_ms: by("tutup")[0]?.ms ?? null,
  };
}
const keluaran = existsSync(BERKAS) ? JSON.parse(readFileSync(BERKAS, "utf8")) : { memori_mb: MEMORI, aktor: AKTOR, run: [] };
mkdirSync(HASIL, { recursive: true });
const simpan = () => writeFileSync(BERKAS, JSON.stringify(keluaran, null, 1));
const sudah = new Set(keluaran.run.map((r) => `${r.skenario}#${r.i}`));
console.log(`Aktor ${AKTOR} | memori ${MEMORI} MB | ${N} run per skenario | skenario: ${PILIH.join(",")} | berkas ${BERKAS}`);

for (const sk of PILIH) {
  const [bhs, k] = SKENARIO[sk] ?? [];
  if (!bhs) { console.error(`Skenario tidak dikenal: ${sk}`); process.exit(2); }
  for (let i = 0; i < N; i++) {
    if (sudah.has(`${sk}#${i}`)) continue;
    const urls = Array.from({ length: k }, (_, j) => kolam[bhs][(i * k + j) % kolam[bhs].length]);
    const rec = { skenario: sk, i, diminta: k };
    try {
      let run = (await api(`/v2/acts/${AKTOR}/runs?memory=${MEMORI}&timeout=120&waitForFinish=60`, { method: "POST", body: JSON.stringify({ urls, max_tokens_out: 3000, ...(TRACE ? { _trace: true } : {}) }) })).data;
      for (let t = 0; t < 3 && !["SUCCEEDED", "FAILED", "ABORTED", "TIMED-OUT"].includes(run.status); t++) run = (await api(`/v2/actor-runs/${run.id}?waitForFinish=60`)).data;
      Object.assign(rec, { runId: run.id, status: run.status, durasi_s: run.stats?.runTimeSecs ?? null, mem_max_mb: run.stats?.memMaxBytes ? Math.round(run.stats.memMaxBytes / 1048576) : null, cu: run.stats?.computeUnits ?? null, datasetId: run.defaultDatasetId });
      if (run.status === "SUCCEEDED") {
        const item = (await api(`/v2/datasets/${run.defaultDatasetId}/items?limit=1`))[0];
        if (item?.results) Object.assign(rec, { ok: item.results.filter((p) => p.status === "ok").length, tokens_out: item.usage?.tokens_out ?? null, elapsed_ms: item.usage?.elapsed_ms ?? null, stopped: item.stopped_reason });
        if (item?.trace) rec.fase = ringkasFase(item.trace);
      }
    } catch (e) { rec.status = "GALAT_SKRIP"; rec.pesan = String(e.message).slice(0, 120); }
    keluaran.run.push(rec); sudah.add(`${sk}#${i}`); simpan();
    process.stdout.write(`${sk} ${i + 1}/${N} ${rec.status}${rec.ok !== undefined ? ` ok=${rec.ok}/${k}` : ""}\r`);
    await sleep(JEDA_MS);
  }
  console.log(`\n${sk} selesai`);
}

// Biaya final: tunggu angka stabil, lalu ambil ulang tiap run.
console.log("\nMenunggu 15 detik agar angka biaya stabil...");
await sleep(Number(arg("tunggu", "15")) * 1000);
for (const r of keluaran.run) {
  if (!r.runId || r.usd !== undefined) continue;
  try { const d = (await api(`/v2/actor-runs/${r.runId}`)).data; r.usd = d.usageTotalUsd ?? null; r.usd_rincian = d.usageUsd ?? null; }
  catch { r.usd = null; }
}
simpan();

// Ringkasan
console.log("\n## Biaya platform per run\n\n| Skenario | Run | Sukses | Halaman ok (rata-rata) | Durasi median / p95 (s) | Memori maks median / maks (MB) | Biaya median (USD) | Biaya p95 (USD) | Biaya maks (USD) |\n|---|---|---|---|---|---|---|---|---|");
const ringkas = {};
for (const sk of PILIH) {
  const rs = keluaran.run.filter((r) => r.skenario === sk);
  const sukses = rs.filter((r) => r.status === "SUCCEEDED");
  const usd = sukses.map((r) => r.usd).filter((x) => typeof x === "number");
  if (!rs.length) continue;
  const ok = sukses.filter((r) => r.ok !== undefined);
  ringkas[sk] = { n: rs.length, sukses: sukses.length, usd_median: usd.length ? median(usd) : null, usd_p95: usd.length ? p95(usd) : null };
  console.log(`| ${sk} | ${rs.length} | ${sukses.length} | ${ok.length ? (ok.reduce((s, r) => s + r.ok, 0) / ok.length).toFixed(2) : "-"} / ${rs[0].diminta} | ${sukses.length ? `${fmt(median(sukses.map((r) => r.durasi_s)), 2)} / ${fmt(p95(sukses.map((r) => r.durasi_s)), 2)}` : "-"} | ${sukses.length ? `${fmt(median(sukses.map((r) => r.mem_max_mb ?? 0)), 0)} / ${Math.max(...sukses.map((r) => r.mem_max_mb ?? 0))}` : "-"} | ${fmt(ringkas[sk].usd_median)} | ${fmt(ringkas[sk].usd_p95)} | ${usd.length ? fmt(Math.max(...usd)) : "-"} |`);
}
const gagal = keluaran.run.filter((r) => r.status !== "SUCCEEDED");
if (gagal.length) console.log(`\nRun tidak sukses: ${gagal.length} (${[...new Set(gagal.map((r) => r.status))].join(", ")}) contoh: ${gagal.slice(0, 3).map((r) => `${r.skenario}#${r.i} ${r.pesan ?? r.status}`).join("; ")}`);
const tanpaUsd = keluaran.run.filter((r) => r.status === "SUCCEEDED" && typeof r.usd !== "number").length;
if (tanpaUsd) console.log(`\nPERINGATAN: ${tanpaUsd} run sukses tidak punya angka biaya (usageTotalUsd kosong). Jalankan ulang perintah yang sama untuk mengambil ulang.`);
const med = Object.values(ringkas).map((r) => r.usd_median).filter((x) => x !== null);
const p = Object.values(ringkas).map((r) => r.usd_p95).filter((x) => x !== null);
if (med.length) {
  const harga = 3 * Math.max(...med), terburuk = Math.max(...p);
  console.log(`\n## Harga (aturan arsitektur: 3 x median skenario termahal, margin p95 minimal 1,5x)\n\nMedian termahal: ${fmt(Math.max(...med), 6)} USD | p95 terburuk: ${fmt(terburuk, 6)} USD\nHarga = 3 x median = ${fmt(harga, 6)} USD per paket | margin p95 = ${(harga / terburuk).toFixed(2)}x -> ${harga / terburuk >= 1.5 ? "LULUS" : "GAGAL"}\nPembanding harga roadmap 0,005 USD: ${(0.005 / Math.max(...med)).toFixed(1)}x median, ${(0.005 / terburuk).toFixed(1)}x p95`);
}
console.log(`\nDisimpan: ${BERKAS}`);
