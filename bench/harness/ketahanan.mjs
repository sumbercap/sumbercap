// G6: uji ketahanan. 1.000 panggilan research() berurutan terhadap server lokal, mencatat pertumbuhan memori.
// Tiap iterasi membuat dan menutup SafeFetcher sendiri, seperti pemakaian nyata. Tanpa jaringan.
//   npm run ketahanan                       lapor saja
//   npm run ketahanan -- --batas-mb=30      gagal (exit 1) bila pertumbuhan RSS setelah pemanasan melebihi 30 MB
import { createServer } from "node:http";
import { research, SafeFetcher } from "../../packages/sumbercap/dist/core/index.js";

const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
const N = Number(arg("iterasi", "1000"));
const PEMANASAN = Number(arg("pemanasan", "200"));
const BATAS = arg("batas-mb", "");
if (typeof global.gc !== "function") { console.error("Jalankan dengan: node --expose-gc bench/harness/ketahanan.mjs"); process.exit(2); }

const paragraf = (k) => `<p>Paragraf ${k} tentang harga pangan dan pasokan di pasar induk. ${"Pedagang menyebut curah hujan, biaya angkut, dan stok gudang memengaruhi harga. ".repeat(4)}Baca <a href="https://contoh.org/rujukan/${k}">rujukan ${k}</a>.</p>`;
const halaman = (n) => `<!doctype html><html lang="id"><head><title>Laporan ${n}</title></head><body><nav>Menu</nav><article><h1>Laporan pasar ${n}</h1>${Array.from({ length: 300 }, (_, k) => (k % 25 === 0 ? `<h2>Bagian ${k / 25}</h2>` : "") + paragraf(k)).join("")}<h2>Referensi</h2>${Array.from({ length: 30 }, (_, k) => `<p>Kutipan ${k} ${"sumber rujukan ".repeat(20)}</p>`).join("")}</article><footer>hak cipta</footer></body></html>`;

const srv = createServer((req, res) => { res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); res.end(halaman(req.url)); });
await new Promise((r) => srv.listen(0, "127.0.0.1", r));
const port = srv.address().port;
const mb = (x) => Math.round((x / 1048576) * 10) / 10;

const cuplikan = [];
const t0 = performance.now();
let gagal = 0;
for (let i = 1; i <= N; i++) {
  const f = new SafeFetcher({ allowPrivateNetwork: true, allowedPorts: [port] });
  try {
    const out = await research({ urls: [`http://127.0.0.1:${port}/halaman-${i}`], query: "kenapa harga pangan naik", max_tokens_out: 1500 }, { fetcher: f, ignoreRobots: true });
    if (out.results[0]?.status !== "ok") gagal++;
  } catch { gagal++; } finally { await f.close(); }
  if (i % 100 === 0) {
    global.gc(); global.gc();
    const m = process.memoryUsage();
    cuplikan.push({ iterasi: i, rss: mb(m.rss), heap: mb(m.heapUsed), eksternal: mb(m.external), buffer: mb(m.arrayBuffers) });
    process.stdout.write(`  ${i}/${N} rss=${mb(m.rss)} MB heap=${mb(m.heapUsed)} MB\r`);
  }
}
const detik = Math.round((performance.now() - t0) / 100) / 10;
srv.closeAllConnections?.(); srv.close();

const setelah = cuplikan.filter((c) => c.iterasi > PEMANASAN);
const kemiringan = (kunci) => {
  const n = setelah.length; if (n < 2) return null;
  const mx = setelah.reduce((s, c) => s + c.iterasi, 0) / n, my = setelah.reduce((s, c) => s + c[kunci], 0) / n;
  const num = setelah.reduce((s, c) => s + (c.iterasi - mx) * (c[kunci] - my), 0), den = setelah.reduce((s, c) => s + (c.iterasi - mx) ** 2, 0);
  return (num / den) * 1000;
};
console.log(`\n\nIterasi: ${N} | gagal: ${gagal} | waktu: ${detik} detik (${Math.round((detik * 1000) / N)} ms per iterasi) | Node ${process.version}`);
console.log("\n| Iterasi | RSS (MB) | Heap terpakai (MB) | Eksternal (MB) | ArrayBuffer (MB) |\n|---|---|---|---|---|");
for (const c of cuplikan) console.log(`| ${c.iterasi} | ${c.rss} | ${c.heap} | ${c.eksternal} | ${c.buffer} |`);
const g = (k) => { const v = kemiringan(k); return v === null ? "-" : v.toFixed(1); };
const tumbuh = setelah.length ? Math.round((setelah.at(-1).rss - setelah[0].rss) * 10) / 10 : null;
console.log(`\nSetelah pemanasan (iterasi > ${PEMANASAN}): kemiringan RSS ${g("rss")} MB per 1000 iterasi | heap ${g("heap")} | eksternal ${g("eksternal")} | selisih RSS awal-akhir ${tumbuh} MB`);
console.log(`RSS maksimum: ${Math.max(...cuplikan.map((c) => c.rss))} MB`);
if (BATAS !== "") {
  const lulus = tumbuh !== null && tumbuh <= Number(BATAS) && gagal === 0;
  console.log(`\nBatas pertumbuhan ${BATAS} MB setelah pemanasan -> ${lulus ? "LULUS" : "GAGAL"}`);
  process.exit(lulus ? 0 : 1);
}
