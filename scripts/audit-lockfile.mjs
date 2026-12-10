// Memeriksa SELURUH pohon dependensi di package-lock.json: umur rilis dan lisensi.
// Pemakaian: npm run audit:deps   (atau: node scripts/audit-lockfile.mjs --sekarang=2026-12-10)
import { readFileSync } from "node:fs";
const arg = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith("--")).map((a) => a.slice(2).split("=")));
const sekarang = arg.sekarang ? new Date(arg.sekarang) : new Date();
const UMUR_MIN_HARI = 14;
const batas = new Date(sekarang.getTime() - UMUR_MIN_HARI * 86_400_000);
batas.setUTCHours(23, 59, 59, 999);
const IZIN = new Set(["MIT", "Apache-2.0", "ISC", "BSD-2-Clause", "BSD-3-Clause", "0BSD", "BlueOak-1.0.0", "CC0-1.0", "Unlicense", "Python-2.0"]);
const IZIN_DEV = new Set([...IZIN, "MPL-2.0", "CC-BY-4.0"]); // alat pengembangan yang tidak ikut terkirim
let pengecualian = {};
try { pengecualian = JSON.parse(readFileSync(new URL("./pengecualian-lisensi.json", import.meta.url), "utf8")); } catch { /* tidak ada */ }

const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));
const paket = new Map();
for (const [path, v] of Object.entries(lock.packages)) {
  if (!path || v.link || !path.includes("node_modules/")) continue; // lewati paket workspace milik sendiri
  const nama = path.split("node_modules/").pop();
  const kunci = `${nama}@${v.version}`;
  const lama = paket.get(kunci);
  paket.set(kunci, { nama, versi: v.version, dev: (lama ? lama.dev : true) && Boolean(v.dev) });
}
function normalisasi(l) {
  if (l == null) return [];
  if (Array.isArray(l)) return l.flatMap(normalisasi);
  if (typeof l === "object") return normalisasi(l.type);
  return String(l).replace(/[()]/g, "").split(/ OR /).map((s) => s.trim());
}
const cache = new Map();
async function registri(nama) {
  if (!cache.has(nama)) {
    cache.set(nama, (async () => {
      for (let i = 0; i < 3; i++) {
        const r = await fetch(`https://registry.npmjs.org/${nama.replace("/", "%2F")}`);
        if (r.ok) return r.json();
      }
      throw new Error(`registri gagal untuk ${nama}`);
    })());
  }
  return cache.get(nama);
}
const daftar = [...paket.values()];
const masalah = [];
let i = 0;
async function pekerja() {
  while (i < daftar.length) {
    const p = daftar[i++];
    const d = await registri(p.nama);
    const terbit = new Date(d.time[p.versi]);
    const lisensi = normalisasi(d.versions[p.versi]?.license);
    const izin = p.dev ? IZIN_DEV : IZIN;
    const luput = pengecualian[p.nama] || pengecualian[`${p.nama}@${p.versi}`];
    if (terbit > batas) masalah.push(`MUDA   ${p.nama}@${p.versi} terbit ${terbit.toISOString().slice(0, 10)}`);
    if (!luput && !lisensi.some((l) => izin.has(l))) masalah.push(`LISENSI ${p.nama}@${p.versi} = ${lisensi.join(",") || "(kosong)"}${p.dev ? " [dev]" : ""}`);
  }
}
await Promise.all(Array.from({ length: 10 }, pekerja));
console.log(`Diperiksa ${daftar.length} paket unik (${daftar.filter((p) => !p.dev).length} runtime, ${daftar.filter((p) => p.dev).length} dev-only). Batas umur: rilis sampai ${batas.toISOString().slice(0, 10)}.`);
if (masalah.length) { console.log(masalah.sort().join("\n")); process.exit(1); }
console.log("LULUS: umur rilis dan lisensi semua paket sesuai aturan.");
