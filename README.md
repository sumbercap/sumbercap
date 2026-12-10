# SumberCap

> **Status: dalam perancangan, belum ada rilis.** / **Status: design phase, nothing released yet.**

**ID.** SumberCap adalah alat gratis dan open source untuk AI agent dan alur otomasi (n8n, Make): satu panggilan untuk mencari di web, membaca halaman, membersihkannya, memilih potongan yang relevan sesuai batas token, dan mengembalikannya lengkap dengan sumber. Rencananya ada dua cara pakai dengan kode yang sama: berjalan di komputer sendiri (gratis) atau sebagai Actor di Apify (berbayar per pemakaian).

**EN.** SumberCap is a free, open-source tool for AI agents and automation flows (n8n, Make): one call to search the web, read pages, clean them, select relevant chunks within a token budget, and return them with sources. The plan is two ways to run the same code: on your own machine (free) or as an Apify Actor (pay per use).

## Status kode / Code status

Kerangka tipis (G2) sudah ada: inti `research`, server MCP lewat stdio, CLI, dan pembungkus Actor Apify. Belum dirilis dan belum ada klaim performa. Panduan pemasangan lengkap menyusul sebelum rilis.

A thin skeleton (G2) exists: the `research` core, an MCP server over stdio, a CLI and an Apify Actor wrapper. Not released yet, and no performance claims are made. Full setup docs will follow before release.

## Dokumen proyek / Project documents

- [`docs/g1-kontrak.md`](docs/g1-kontrak.md): kontrak masukan dan keluaran / input and output contract.
- [`docs/keputusan-g3.md`](docs/keputusan-g3.md): dependensi terkunci dan aturan rantai pasokan / locked dependencies and supply-chain rules.
- [`docs/g2-uji-manual.md`](docs/g2-uji-manual.md): panduan uji manual di Apify, n8n, dan Make / manual test guide.

## Pengembangan / Development

Disarankan memakai GitHub Codespaces (konfigurasi ada di `.devcontainer/`). Perintah:

```bash
npm ci                 # pasang persis sesuai package-lock.json
npm run audit:deps     # periksa umur rilis (>= 14 hari) dan lisensi seluruh dependensi
npm run kunci          # memasang/memperbarui dependensi dengan batas umur 14 hari
npm run check          # build, typecheck, uji, dan audit dependensi sekaligus
```

## Lisensi / License

Apache-2.0.
