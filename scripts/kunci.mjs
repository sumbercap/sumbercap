// Memasang dependensi hanya dari versi yang sudah terbit minimal 14 hari (aturan ADR-009).
// Pemakaian: npm run kunci            -> npm install dengan batas umur
//            SEKARANG=2026-12-10 npm run kunci   -> memakai tanggal acuan lain
import { spawnSync } from "node:child_process";
const hari = Number(process.env.UMUR_MIN_HARI ?? 14);
const sekarang = process.env.SEKARANG ? new Date(process.env.SEKARANG) : new Date();
const batas = new Date(sekarang.getTime() - hari * 86_400_000);
batas.setUTCHours(23, 59, 59, 0);
const iso = batas.toISOString().replace(".000", "");
console.log(`Hanya versi yang terbit sampai ${iso} (umur minimal ${hari} hari).`);
const r = spawnSync("npm", ["install", `--before=${iso}`, "--ignore-scripts", ...process.argv.slice(2)], { stdio: "inherit" });
process.exit(r.status ?? 1);
