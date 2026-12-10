# G3: Pustaka dan versi terkunci

**Tanggal acuan:** 10 Desember 2026. **Aturan umur:** hanya rilis yang terbit sampai 26 November 2026.
**Bukti:** lockfile dibangkitkan dengan `npm install --before=2026-11-26T23:59:59Z`, lalu `npm run audit:deps` memeriksa 275 paket unik (lulus), dan `npm ci` pada salinan bersih memasang versi yang sama.

## Versi yang dikunci

| Paket | Versi | Lisensi | Catatan |
|---|---|---|---|
| typescript | 6.0.3 | Apache-2.0 | 7.0.2 lulus uji yang sama, dijalankan sebagai pemeriksaan tambahan di CI (tidak memblokir) |
| @types/node | 24.19.4 | MIT | Mengikuti runtime Node 24 |
| @modelcontextprotocol/server | 2.4.0 | Apache-2.0 | 2.5.0 terbit 8 Des, memenuhi umur pada 22 Des |
| @modelcontextprotocol/node | 2.1.2 | Apache-2.0 | |
| zod | 4.6.7 | MIT | |
| undici | 7.30.2 | MIT | Jalur 7.x, Node >= 20.18. Jalur 8.x butuh Node >= 22.19 |
| @mozilla/readability | 0.6.0 | Apache-2.0 | |
| linkedom | 0.18.15 | ISC | |
| turndown + @types/turndown | 7.2.5 + 5.0.6 | MIT | turndown tidak membawa tipe sendiri |
| ipaddr.js | 2.5.0 | MIT | |
| robots-parser | 3.1.2 | MIT | Terbit 26 Nov 2026, tepat 14 hari pada tanggal acuan |
| gpt-tokenizer | 4.1.2 | MIT | |
| p-limit | 7.3.3 | MIT | |
| commander | 15.1.0 | MIT | Node >= 22.12 |
| vitest (dev) | 5.1.2 | MIT | Node ^22.12 atau >= 24 |
| apify (hanya Actor) | 3.8.0 | Apache-2.0 | 4.0.0 terbit 3 Des, tidak dipakai di v1.0 |

`engines.node` = `>=22.12` (ditentukan oleh commander dan vitest). Docker Actor memakai Node 24.

## Aturan

1. Rilis harus berumur minimal 14 hari, **termasuk dependensi turunan** (dijaga `npm run kunci`, diperiksa `npm run audit:deps`).
2. Lisensi paket runtime: MIT, Apache-2.0, ISC, BSD, 0BSD, BlueOak, CC0. Alat dev yang tidak terkirim boleh juga MPL-2.0 dan CC-BY-4.0.
3. Paket npm `sumbercap` (36 paket di pohonnya) lolos tanpa pengecualian. Tiga pengecualian lisensi hanya ada di pohon `apify` (Actor), dicatat di `scripts/pengecualian-lisensi.json`.
4. `npm ci` (bukan `npm install`) di CI dan Docker. `ignore-scripts=true` di `.npmrc`.
5. `packages/sumbercap/src/core` tidak boleh mengimpor `mcp`, `cli`, `@modelcontextprotocol/*`, `commander`, atau `apify` (dijaga di CI mulai G2).
