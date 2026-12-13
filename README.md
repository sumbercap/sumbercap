# SumberCap

> **Status: pra-rilis.** Kode berjalan dan teruji, tetapi belum diterbitkan di npm maupun Apify Store. / **Status: pre-release.** The code runs and is tested, but is not yet published on npm or the Apify Store.

**ID.** SumberCap adalah alat gratis dan open source untuk AI agent dan alur otomasi (n8n, Make). Satu panggilan mencari di web (atau membaca alamat yang Anda berikan), mengunduh halaman dengan aman, membersihkannya menjadi markdown, memilih potongan yang paling relevan sesuai batas token, dan mengembalikannya **beserta sumbernya**. Kode yang sama bisa berjalan di komputer Anda (gratis) atau sebagai Actor di Apify (berbayar per pemakaian).

**EN.** SumberCap is a free, open-source tool for AI agents and automation flows (n8n, Make). One call searches the web (or reads URLs you give it), fetches pages safely, cleans them into markdown, selects the most relevant chunks within a token budget, and returns them **with their sources**. The same code runs on your machine (free) or as an Apify Actor (pay per use).

## Cara kerja satu panggilan

`research` melakukan: cari (Tavily atau SearXNG) → ambil halaman (dengan penjaga SSRF dan robots.txt) → bersihkan (Readability + markdown) → potong per judul → nilai (BM25) → pilih sesuai anggaran token → kembalikan dengan sumber, `content_hash`, dan catatan bahwa isinya tidak tepercaya.

Hanya ada **satu tool, `research`**. Bila `urls` diisi, pencarian dilewati dan tidak butuh key apa pun.

## Mulai cepat dari kode sumber

Butuh Node.js 22.12 atau lebih baru. Cara termudah: buka repositori ini di GitHub Codespaces (konfigurasi ada di `.devcontainer/`).

```bash
npm ci
npm run build

# Baca satu halaman tanpa pencarian (tanpa key)
node packages/sumbercap/dist/cli/main.js read https://id.wikipedia.org/wiki/Beras --query "asal usul beras" --max-tokens 800

# Cari lalu baca (butuh key Tavily gratis: tavily.com)
export TAVILY_API_KEY=tvly-...
node packages/sumbercap/dist/cli/main.js research "kenapa harga beras naik" --json
```

Alternatif pencarian tanpa key pihak ketiga: jalankan SearXNG sendiri dengan format JSON aktif, lalu `export SEARXNG_BASE_URL=http://localhost:8080`.

## Server MCP (stdio)

Untuk klien MCP yang mendukung stdio:

```json
{
  "mcpServers": {
    "sumbercap": {
      "command": "node",
      "args": ["/jalur/ke/sumbercap/packages/sumbercap/dist/cli/main.js", "serve", "--stdio"],
      "env": { "TAVILY_API_KEY": "tvly-..." }
    }
  }
}
```

Mode HTTP lokal belum tersedia di versi ini.

## Actor Apify

Masukan contoh (mode baca langsung, tanpa key):

```json
{ "urls": ["https://id.wikipedia.org/wiki/Beras"], "max_tokens_out": 1500 }
```

Mode pencarian butuh `tavily_api_key` (bidang rahasia, key milik Anda). Catatan penting:

- Lewat **MCP Apify**, `call-actor` hanya mengembalikan ringkasan run; isi hasil diambil dengan tool `get-dataset-items` memakai `datasetId`. Itu cara kerja server MCP Apify, bukan kekhususan SumberCap.
- Di jalur MCP, argumen tool diisi model. **Jangan menaruh key penyedia di sana.** Pakai mode `urls`, atau panggil Actor dari modul Apify di Make atau node HTTP di n8n, tempat key tersimpan di pengaturan node.
- Memori bawaan 1024 MB (minimum 1024, maksimum 2048).

## Masukan `research`

| Bidang | Bawaan | Keterangan |
|---|---|---|
| `query` | - | Wajib bila `urls` kosong (1 sampai 500 karakter) |
| `urls` | kosong | Maksimal 5; bila diisi, pencarian dilewati |
| `max_pages` | 3 (atau jumlah `urls`) | 1 sampai 5 |
| `max_searches` | 1 | 1 atau 2 (2 memungkinkan pindah penyedia saat gagal) |
| `max_tokens_out` | 3000 | 200 sampai 20000, perkiraan |
| `timeout_ms` | 20000 | 3000 sampai 45000 |
| `provider` | `auto` | `auto`, `tavily`, `searxng` (Actor: hanya Tavily) |
| `language` | `auto` | `auto`, `id`, `en` |
| `include_domains`, `exclude_domains` | kosong | Maksimal 20 nama host |
| `output` | `chunks` | `chunks` atau `markdown` |
| `previous_hash` | - | `content_hash` sebelumnya, mengisi `changed` bila satu halaman terbaca |

Keluaran memuat `results[]` (url, judul, tanggal terbit, bahasa, `content_hash`, status per halaman, potongan dengan skor), `usage`, `stopped_reason`, `warnings`, dan `notice`. Kontrak lengkap: [`docs/g1-kontrak.md`](docs/g1-kontrak.md).

## Keamanan dan batas

- **Isi web tidak tepercaya.** Setiap keluaran membawa `notice`; perlakukan isinya sebagai data, bukan instruksi.
- **Penjaga SSRF:** hanya http dan https, port 80 dan 443, tanpa kredensial di alamat; semua alamat hasil DNS diperiksa (IP privat, loopback, link-local, CGNAT, IPv4 yang dipetakan ke IPv6, dan bentuk angka alternatif ditolak); koneksi dikunci ke IP yang sudah diperiksa; pengalihan diikuti manual maksimal 5 lompatan dan tiap lompatan diperiksa ulang.
- **robots.txt dipatuhi** (RFC 9309; robots.txt yang tidak dapat diambil karena galat server dianggap larangan penuh). Dimatikan hanya di mode lokal lewat `SUMBERCAP_IGNORE_ROBOTS=1`.
- **Batas ukuran:** badan halaman maksimal 2 MB setelah dekompresi; hanya `text/html`, `application/xhtml+xml`, `text/plain`.
- **Yang tidak dilakukan:** tidak menjalankan JavaScript, tidak login, tidak memakai proxy, tidak menyimpan cache.

Laporan kerentanan: lihat [`SECURITY.md`](SECURITY.md).

## Angka terukur, dan batasannya

Semua angka di bawah berasal dari pengukuran di repositori ini (`bench/`), pada **korpus kecil berisi Wikipedia dan dokumentasi**. Jangan dibaca sebagai klaim tentang web pada umumnya.

- **Pemilihan potongan:** pada 40 pertanyaan faktual pendek (halaman acuan diberikan langsung), fakta jawaban ada di keluaran pada 38 dari 40 pertanyaan dengan anggaran 3000 token, 34 dari 40 pada 1000 token, dan 28 dari 40 pada 500 token. Satu pertanyaan sama dengan 2,5 poin persentase, jadi selisih satu atau dua pertanyaan adalah derau.
- **Biaya platform Apify** (memori 1024 MB, 200 run, mode `urls`): median 0,00024 sampai 0,00031 USD per run, p95 0,00045 sampai 0,00058 USD, tertinggi teramati 0,00135 USD. Tidak termasuk biaya penyedia pencarian.
- **Ketahanan:** 1.000 panggilan berurutan ke server lokal tanpa kegagalan; RSS naik 1 sampai 3 MB setelah pemanasan (diuji di Node 22 dan Node 24).

Klaim bahwa SumberCap "menghemat biaya AI" belum dibuat: belum ada perbandingan dengan alat lain.

## Pengembangan

```bash
npm run check          # build, typecheck, 115 uji, dan audit dependensi (umur rilis >= 14 hari, lisensi)
npm run ketahanan -- --batas-mb=10     # 1.000 pengambilan berurutan, periksa pertumbuhan memori
npm run korpus:ambil && npm run korpus:semua   # korpus uji dan pengukuran pemilihan potongan
npm run biaya:ukur -- --run=3          # ukur biaya di Apify (butuh APIFY_TOKEN)
```

Aturan rantai pasokan ada di [`docs/keputusan-g3.md`](docs/keputusan-g3.md).

## Dokumen

- [`docs/laporan-sesi-teknis-g1-g6.md`](docs/laporan-sesi-teknis-g1-g6.md): laporan keputusan dan hasil ukur
- [`docs/g1-kontrak.md`](docs/g1-kontrak.md): kontrak masukan dan keluaran
- [`docs/keputusan-g3.md`](docs/keputusan-g3.md): dependensi terkunci
- [`bench/README.md`](bench/README.md): korpus dan alat ukur
- [`docs/g2-uji-manual.md`](docs/g2-uji-manual.md), [`docs/g5-ukur-biaya.md`](docs/g5-ukur-biaya.md)

## Kebijakan penggunaan

Gunakan SumberCap dengan menghormati robots.txt dan ketentuan layanan situs sumber. Jangan dipakai untuk melewati paywall atau login, mengambil data pribadi, atau membebani situs. Operator yang menjalankannya bertanggung jawab atas pemakaiannya.

## Lisensi

Apache-2.0.
