# SumberCap

> **Status: dalam perancangan, belum ada rilis.** / **Status: design phase, nothing released yet.**

**ID.** SumberCap adalah alat gratis dan open source untuk AI agent dan alur otomasi (n8n, Make): satu panggilan untuk mencari di web, membaca halaman, membersihkannya, memilih potongan yang relevan sesuai batas token, dan mengembalikannya lengkap dengan sumber. Rencananya ada dua cara pakai dengan kode yang sama: berjalan di komputer sendiri (gratis) atau sebagai Actor di Apify (berbayar per pemakaian).

**EN.** SumberCap is a free, open-source tool for AI agents and automation flows (n8n, Make): one call to search the web, read pages, clean them, select relevant chunks within a token budget, and return them with sources. The plan is two ways to run the same code: on your own machine (free) or as an Apify Actor (pay per use).

## Yang belum ada / Not yet available

Belum ada kode yang bisa dijalankan. Dokumen ini akan diperbarui saat versi pertama (kerangka tipis) berjalan. Isi lengkap (pemasangan lima menit, contoh, batasan, kebijakan penggunaan) menyusul sebelum rilis.

There is no runnable code yet. This README will be updated when the first working skeleton exists. Full content (five-minute setup, examples, limits, usage policy) will follow before release.

## Dokumen proyek / Project documents

- [`docs/keputusan-g3.md`](docs/keputusan-g3.md): dependensi terkunci dan aturan rantai pasokan / locked dependencies and supply-chain rules.

## Pengembangan / Development

Disarankan memakai GitHub Codespaces (konfigurasi ada di `.devcontainer/`). Perintah:

```bash
npm ci                 # pasang persis sesuai package-lock.json
npm run audit:deps     # periksa umur rilis (>= 14 hari) dan lisensi seluruh dependensi
npm run kunci          # memasang/memperbarui dependensi dengan batas umur 14 hari
```

## Lisensi / License

Apache-2.0.
