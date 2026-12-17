// Menyiapkan dan memeriksa paket npm `sumbercap` sebelum diterbitkan. Dijalankan lewat `npm run paket:siapkan`.
// Tidak memakai prepack/prepublishOnly karena .npmrc repositori memakai ignore-scripts=true (skrip itu tidak akan berjalan).
import { copyFileSync, existsSync, readFileSync } from "node:fs";

const akar = new URL("../", import.meta.url);
const paket = new URL("../packages/sumbercap/", import.meta.url);
const gagal = (m) => { console.error(`GAGAL: ${m}`); process.exit(1); };

const lisensi = new URL("LICENSE", akar);
if (!existsSync(lisensi)) gagal("LICENSE tidak ada di akar repositori.");
const teks = readFileSync(lisensi, "utf8");
if (!/Apache License/i.test(teks) || !/Version 2\.0/.test(teks)) gagal("LICENSE di akar bukan Apache-2.0.");
copyFileSync(lisensi, new URL("LICENSE", paket));

if (!existsSync(new URL("README.md", paket))) gagal("packages/sumbercap/README.md tidak ada.");
const pj = JSON.parse(readFileSync(new URL("package.json", paket), "utf8"));
if (pj.private) gagal("package.json paket bertanda private.");
if (pj.repository?.url !== "git+https://github.com/sumbercap/sumbercap.git") gagal(`repository.url salah: ${pj.repository?.url}`);
if (pj.publishConfig?.provenance) gagal("publishConfig.provenance harus tidak diisi untuk publikasi manual (G8 mengaktifkannya lewat trusted publishing).");
for (const f of ["dist/cli/main.js", "dist/core/index.js", "dist/core/index.d.ts"]) if (!existsSync(new URL(f, paket))) gagal(`${f} tidak ada; build belum dijalankan.`);
const { VERSION } = await import(new URL("dist/core/version.js", paket));
if (VERSION !== pj.version) gagal(`VERSION di kode (${VERSION}) berbeda dari package.json (${pj.version}).`);
const cli = readFileSync(new URL("dist/cli/main.js", paket), "utf8");
if (!cli.startsWith("#!/usr/bin/env node")) gagal("dist/cli/main.js kehilangan baris shebang.");
console.log(`Siap: ${pj.name}@${pj.version} | LICENSE disalin | README ada | dist ada | VERSION cocok | repository.url cocok`);
