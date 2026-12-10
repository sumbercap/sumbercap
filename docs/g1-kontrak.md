# G1: Kontrak tool `research` (final)

Dibekukan setelah persetujuan. Perubahan setelah ini lewat catatan keputusan baru.

## Masukan

| Bidang | Tipe | Bawaan | Aturan |
|---|---|---|---|
| `query` | teks 1-500 | - | Wajib bila `urls` kosong |
| `urls` | daftar teks, maks 5 | kosong | Bila diisi, pencarian dilewati dan key penyedia tidak diperlukan |
| `max_pages` | bilangan bulat 1-5 | 3, atau jumlah `urls` | Jumlah `urls` tidak boleh melebihinya |
| `max_searches` | 1-2 | 1 | 2 memungkinkan pindah penyedia saat gagal |
| `max_tokens_out` | 200-20000 | 3000 | Perkiraan |
| `timeout_ms` | 3000-45000 | 20000 | Pemanggilan lewat MCP Apify menunggu paling lama 45 detik |
| `provider` | auto, tavily, searxng | auto | Actor Apify hanya tavily |
| `language` | auto, id, en | auto | Hanya memengaruhi penilaian relevansi |
| `include_domains`, `exclude_domains` | daftar host, maks 20 | kosong | Disaring juga oleh SumberCap sendiri |
| `output` | chunks, markdown | chunks | Bila markdown: `markdown` terisi, `chunks` kosong |
| `previous_hash` | `sha256:` + 64 heks | - | Mengisi `changed` bila tepat satu halaman terbaca |

Dibuang dari rancangan awal: `country`, `freshness`, `max_cost_usd` (di Apify, batas biaya adalah opsi run `maxTotalChargeUsd`, bukan masukan Actor).

## Keluaran

Seperti arsitektur 6.3. Perbedaan hasil G1/G2:

- `usage.cost_usd` bernilai `null` (lokal tidak menghitung biaya).
- `results[].error_code` hanya ada bila `status` bukan `ok`.
- Pencarian tanpa hasil bukan galat: keluaran normal dengan `stopped_reason = "no_results"` dan peringatan `NO_RESULTS`.
- Galat fatal (menggagalkan panggilan): `INVALID_INPUT`, `PROVIDER_NOT_CONFIGURED`, `PROVIDER_AUTH`, `PROVIDER_RATE_LIMIT`, `PROVIDER_ERROR`, `BUDGET_EXHAUSTED` (hanya di Actor, saat batas biaya run tidak muat satu paket).
- Galat per halaman tidak menggagalkan panggilan; lihat `status` dan `error_code`.

## Penagihan Apify

Satu event `research-package` per panggilan, hanya bila minimal satu halaman berstatus `ok`, ditagih setelah hasil ditulis ke dataset. Besaran harga ditetapkan di G5.

## Perilaku keamanan yang sudah ditetapkan di kode

- Hanya http dan https, port 80 dan 443, tanpa nama pengguna atau sandi di alamat.
- Semua alamat hasil DNS diperiksa, koneksi dikunci ke IP tervalidasi, ditolak bila satu saja terlarang.
- Pengalihan manual maksimal 5 lompatan, tiap lompatan divalidasi ulang.
- Badan maksimal 2 MB setelah dekompresi, hanya `text/html`, `application/xhtml+xml`, `text/plain`.
- robots.txt dipatuhi (RFC 9309; 5xx dianggap larangan penuh). Dapat dimatikan hanya di mode lokal dengan `SUMBERCAP_IGNORE_ROBOTS=1`.
