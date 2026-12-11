// Mengunduh 100 halaman korpus ke bench/corpus/snapshot/ (TIDAK ikut Git: hak cipta).
// Pemakaian: npm run korpus:ambil            -> hanya yang belum ada
//            npm run korpus:ambil -- --ulang -> unduh ulang semuanya
//            npm run korpus:ambil -- --hanya=id-beras,en-rice
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { RobotsChecker, SafeFetcher } from "../../packages/sumbercap/dist/core/index.js";

const KORPUS = process.env.KORPUS_DIR ?? fileURLToPath(new URL("../corpus/", import.meta.url));
const SNAP = join(KORPUS, "snapshot");
const ulang = process.argv.includes("--ulang");
const hanya = (process.argv.find((a) => a.startsWith("--hanya=")) ?? "").slice(8).split(",").filter(Boolean);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

mkdirSync(SNAP, { recursive: true });
const daftar = JSON.parse(readFileSync(join(KORPUS, "urls.json"), "utf8")).halaman;
const manifestPath = join(SNAP, "manifest.json");
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : {};
const antrean = daftar.filter((h) => (hanya.length ? hanya.includes(h.id) : true) && (ulang || manifest[h.id]?.status !== "ok"));
console.log(`Mengunduh ${antrean.length} dari ${daftar.length} halaman ke ${SNAP}`);

const fetcher = new SafeFetcher();
const robots = new RobotsChecker(fetcher);
let selesai = 0;
async function pekerja() {
  while (antrean.length) {
    const h = antrean.shift();
    const catat = (o) => { manifest[h.id] = { id: h.id, url: h.url, bahasa: h.bahasa, ...o, waktu: new Date().toISOString() }; };
    try {
      if (!(await robots.isAllowed(h.url))) catat({ status: "robots_disallowed" });
      else {
        const p = await fetcher.fetchPage(h.url);
        writeFileSync(join(SNAP, `${h.id}.html`), p.body);
        catat({ status: "ok", final_url: p.finalUrl, bytes: Buffer.byteLength(p.body), truncated: p.truncated });
      }
    } catch (e) {
      catat({ status: "gagal", error_code: e.code ?? "FETCH_FAILED", pesan: String(e.message).slice(0, 160) });
    }
    selesai++;
    if (selesai % 10 === 0) console.log(`  ${selesai} selesai`);
    await sleep(700);
  }
}
await Promise.all([pekerja(), pekerja()]);
await fetcher.close();
writeFileSync(manifestPath, JSON.stringify(manifest, null, 1));

const semua = daftar.map((h) => manifest[h.id]?.status ?? "belum");
const hitung = (s) => semua.filter((x) => x === s).length;
console.log(`\nRINGKASAN: ok ${hitung("ok")} | gagal ${hitung("gagal")} | robots_disallowed ${hitung("robots_disallowed")} | belum ${hitung("belum")} (dari ${daftar.length})`);
const buruk = daftar.filter((h) => manifest[h.id] && manifest[h.id].status !== "ok");
if (buruk.length) {
  console.log("\nHalaman bermasalah (perlu diganti di bench/corpus/urls.json):");
  for (const h of buruk) console.log(`  ${h.id}  ${manifest[h.id].status}  ${manifest[h.id].error_code ?? ""} ${manifest[h.id].pesan ?? ""}`);
}
