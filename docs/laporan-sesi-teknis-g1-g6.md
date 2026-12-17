# Laporan sesi teknis SumberCap: gerbang G1 sampai G6

**Tanggal:** 13 Desember 2026
**Penyusun:** Claude (technical architect, leader), untuk Steven (junior technical architect)
**Repositori:** `sumbercap/sumbercap` (dipindah ke organisasi GitHub pada 13 Des 2026; sebelumnya `Steven-Tampubolon/sumbercap`) | **Actor Apify:** `steven_oktavian/sumbercap`
**Ruang lingkup:** sesi teknis dan arsitektur. Keputusan bisnis tidak dibuka ulang.

---

## 1. Ringkasan

Enam gerbang di `arsitektur-teknis.md` (Bagian 14.1) sudah dijalankan. Semuanya memenuhi kriteria "selesai bila" yang tertulis di sana. Beberapa gerbang menghasilkan temuan yang mengubah rancangan, dan beberapa keputusan sengaja ditunda ke v1.1 karena buktinya belum cukup.

| Gerbang | Kriteria arsitektur | Status | Bukti utama |
|---|---|---|---|
| G1 | Skema masukan dan keluaran dibekukan | **Lulus** | `docs/g1-kontrak.md`; kontrak diuji oleh 7 uji skema |
| G2 | Satu pertanyaan dari n8n (MCP) dan Make (Apify) menghasilkan keluaran | **Lulus** | n8n lewat HTTP 5,7 detik; n8n lewat MCP berhasil (2 langkah); Make berhasil |
| G3 | Pustaka dikunci, lockfile dibuat | **Lulus** | 275 paket diaudit (umur rilis dan lisensi); hasil identik di dua mesin |
| G4 | 100 halaman dan 20 pertanyaan tersedia | **Lulus** | 100/100 halaman terunduh dan terekstraksi; 20 pertanyaan dev + 20 pertanyaan holdout |
| G5 | Protokol biaya dijalankan, harga ditetapkan | **Lulus** | 200 run akhir pada 1024 MB; margin p95 1,61 kali (aturan 1,5 kali) |
| G6 | Suite SSRF dan uji ketahanan lulus | **Lulus** | 57 uji SSRF; 1.000 iterasi tanpa kegagalan di Node 22 dan Node 24, pertumbuhan memori 1 sampai 3,3 MB |

Seluruh rangkaian uji otomatis: **115 uji, 0 gagal**, ditambah audit rantai pasokan yang lulus.

Tiga hal yang perlu dibaca sebelum yang lain:

1. **Semua angka mutu berasal dari korpus kecil** (Wikipedia dan dokumentasi). Tidak ada yang boleh dipakai sebagai klaim tentang web pada umumnya (Bagian 9).
2. **Pengukuran biaya menemukan tiga cacat nyata** di kode yang tidak terlihat oleh uji lain (Bagian 5). Itu alasan utama G5 memakan lebih banyak putaran daripada yang direncanakan.
3. **Jalur MCP Apify punya batasan desain** untuk key penyedia pencarian (Bagian 6.2) yang belum punya solusi dan harus diputuskan sebelum rilis.

---

## 2. Tujuan dan batasan

- **Tujuan proyek:** produk tools teknologi yang baik, siap rilis, dan berguna; sasaran penghasilan, pengguna, dan portofolio.
- **Batasan:** semua proses gratis (GitHub, Codespaces, Apify paket gratis, n8n Community, Make gratis, Tavily gratis).
- **Aturan kerja sesi:** keputusan tegas disertai alasan; kode produk baru ditulis setelah G1 sampai G3 dibahas; angka tidak boleh diisi dari perkiraan.
- **Cara ukur:** aturan keputusan ditulis **sebelum** melihat hasil (G4 dan G5), supaya angka tidak dipilih menurut selera.

---

## 3. Keputusan yang diambil

| Hal | Keputusan | Dasar |
|---|---|---|
| Nama | **SumberCap** (proyek, repositori, paket npm tanpa scope) | Pemeriksaan ketersediaan di npm, PyPI, GitHub |
| Lingkungan kerja | GitHub Codespaces sebagai bawaan; lokal boleh | Pengguna tidak menjalankan aplikasi di laptop |
| Jumlah tool | **Satu: `research`** (`read_pages` digabung lewat `urls`) | Satu Actor Apify hanya punya satu skema masukan |
| Penyedia pencarian v1.0 | Tavily dan SearXNG | Brave butuh kartu kredit; `apify_serp` bertentangan dengan roadmap Bagian 3.1 |
| Batas biaya online | Opsi run Apify `maxTotalChargeUsd`, bukan masukan Actor; `max_cost_usd` dihapus dari skema | Dokumentasi Apify dan SDK |
| Struktur repositori | Dua workspace: `packages/sumbercap` (core, mcp, cli) dan `packages/apify-actor`; `.actor/` di akar | `apify` membawa sekitar 230 paket turunan; `apify push` tidak mendukung monorepo dengan konteks Docker di atas foldernya |
| TypeScript | 6.0.3 (7.0.2 lulus uji kompilasi yang sama, ditunda) | Lebih lama di lapangan |
| `engines.node` | `>=22.12` | Batas `commander` 15.1.0 dan `vitest` 5.1.2 |
| `undici` | 7.30.2 (jalur 7.x) | Jalur 8.x butuh Node 22.19 |
| `apify` (SDK) | 3.8.0 | 4.0.0 baru berumur kurang dari 14 hari saat G3 |
| Memori Actor | **1024 MB** (minimum 1024, maksimum 2048) | Aturan G5 (Bagian 4.5) |
| robots.txt | Dipatuhi (RFC 9309); dimatikan hanya di mode lokal lewat variabel lingkungan | Kebijakan penggunaan yang aman |
| `content_hash` | Dari markdown setelah dibersihkan dan dinormalkan (NFC, spasi); tautan ikut terhitung | Tanpa pengabaian angka atau tanggal agar perubahan harga tertangkap |
| `cost_usd` lokal | `null` | Tidak ada tabel harga penyedia |
| Pembuangan bagian rujukan | **Ya** | Token halaman turun 19% (id) dan 40% (en); recall setara |
| Judul potongan bersih dari markup tautan | **Ya** | Bug nyata terlihat di diagnosa |
| URL tautan tidak ikut dinilai | **Ya** | Lebih baik pada set pengembangan |
| Stemming ringan | **Tidak** | Gagal aturan keputusan pada pertanyaan baru |
| Tautan jadi teks di keluaran | **Ditunda ke v1.1** | Gagal aturan keputusan (kalah 1 pertanyaan), tetapi hemat 46% token |
| Gerbang pengganti pembersih (Trafilatura) | **Ditunda ke v1.1** | Tidak ada teks acuan untuk menghitung F1; tidak ada bukti masalah pada Readability |
| Harga Apify | Harga roadmap 0,005 USD tetap; batas bawah teknis sekitar 0,0017 USD | Bagian 4.5 |

---

## 4. Hasil per gerbang

### 4.1 G1: kontrak masukan dan keluaran

Kontrak dibekukan di `docs/g1-kontrak.md`. Perubahan dari rancangan awal: `country`, `freshness`, `max_cost_usd` dibuang; `max_pages` dan `urls` dibatasi 5; `timeout_ms` bawaan 20.000 (maksimum 45.000) karena pemanggilan MCP Apify menunggu paling lama 45 detik; pencarian tanpa hasil adalah keluaran normal (`stopped_reason = "no_results"`), bukan galat.

### 4.2 G2: ujung ke ujung

| Uji | Hasil | Catatan |
|---|---|---|
| T1a sampai T1e (Console Apify) | Lulus | **Dilaporkan pengguna**, tidak diverifikasi langsung |
| T2: n8n, node HTTP ke API Apify | Lulus, 5.719 ms | Satu sampel, termasuk start dingin Actor |
| T3: Make, modul Run an Actor dan Get Dataset Items | Lulus | Dibuktikan tangkapan layar; waktu tidak dicatat |
| T4: n8n, node MCP Client lewat `mcp.apify.com` | Lulus, 12.853 ms | Mengembalikan **ringkasan run**, bukan isi hasil |
| T4b: `get-dataset-items` lewat MCP | Lulus, 2.753 ms | Mengembalikan isi hasil lengkap |

Temuan: `call-actor` di server MCP Apify mengembalikan status dan ID penyimpanan; isi hasil diambil dengan tool kedua. Run T4 berlangsung 4,35 detik di Actor, memakai 251 MB, dan 0,004836 compute unit, yang berarti run itu **memesan 4 GB** (memori bawaan saat itu), jauh lebih besar dari kebutuhan.

### 4.3 G3: pustaka dan rantai pasokan

- 275 paket unik diaudit: umur rilis minimal 14 hari (termasuk dependensi turunan, dijaga `--before`) dan lisensi. Hasil identik di mesin saya dan di Codespace pengguna.
- Paket npm `sumbercap` hanya punya 36 paket di pohonnya, semuanya berlisensi permisif tanpa pengecualian. Tiga pengecualian lisensi hanya ada di pohon `apify` (Actor), dicatat di `scripts/pengecualian-lisensi.json`.
- API MCP SDK v2 diverifikasi pada paket terpasang (`serveStdio`, `createMcpHandler`, penjaga host dan origin di adapter Node).
- Detail versi: `docs/keputusan-g3.md`.

### 4.4 G4: korpus dan mutu pemilihan potongan

**Korpus v0:** 100 halaman (50 Indonesia, 50 Inggris; ensiklopedia dan dokumentasi). 100/100 terunduh, 100/100 terekstraksi. Median token halaman bersih: 25.897 (id) dan 32.046 (en); setelah bagian rujukan dibuang: 21.104 dan 19.340. Alamat URL di dalam tautan menyumbang median 50% (id) dan 49% (en) dari token halaman.

**Dua set pertanyaan:** set pengembangan (20, dipakai menyetel) dan set holdout (20, ditulis **setelah** penyetelan dan tidak dipakai menyetel). Fakta jawaban ditulis dari ingatan, lalu alat ukur memeriksa tiap fakta ada di halaman penuh: 40 dari 40 valid.

Recall (fakta jawaban ada di potongan terpilih; halaman acuan diberikan langsung):

| Varian | Dev 500 | Dev 1000 | Dev 3000 | Holdout 500 | Holdout 1000 | Holdout 3000 |
|---|---|---|---|---|---|---|
| V0 perilaku lama | 9 | 15 | 18 | 16 | 18 | 19 |
| V1 + judul bersih | 10 | 15 | 18 | 16 | 18 | 19 |
| V2 + buang rujukan | 9 | 13 | 18 | 16 | 18 | 19 |
| **V3 + URL tidak dinilai (dikirim)** | **12** | **15** | **19** | **16** | **19** | **19** |
| V4 + stemming | 12 | 16 | 20 | 15 | 19 | 20 |
| V5 V4 tanpa buang rujukan | 12 | 16 | 20 | 15 | 19 | 20 |
| V6 V4 + tautan jadi teks | 14 | 16 | 20 | 17 | 19 | 20 |
| V7 V3 + tautan jadi teks | 15 | 15 | 20 | 17 | 18 | 19 |

(Setiap angka dari 20 pertanyaan; satu pertanyaan = 5 poin persentase.)

**Aturan keputusan (ditulis sebelum hasil) dan penerapannya:**
1. Stemming menyala bila V4 ≥ V0 di ketiga anggaran pada holdout. V4 = 15 lawan V0 = 16 pada anggaran 500, jadi **gagal, stemming mati**.
2. Buang rujukan tetap menyala kecuali V5 unggul 2 poin atau lebih dalam total. V5 sama dengan V4, jadi **tetap menyala**.
3. V7 dipakai bila V7 ≥ V3 di setiap anggaran pada kedua set. Pada holdout, anggaran 1000, V7 = 18 lawan V3 = 19, jadi **gagal; tautan dipertahankan**.

**Konfigurasi yang dikirim (V3):** 38 dari 40 pertanyaan pada anggaran 3000, 34 dari 40 pada 1000, 28 dari 40 pada 500. Keuntungan terhadap V0 kecil (+3, 0, +1 pada set dev; 0, +1, 0 pada holdout) dan belum dapat dibedakan dari derau. Yang terbukti hanya bahwa perbaikan ini tidak merugikan dan membersihkan keluaran.

**Peringatan metodologi:** pada set dev, penyebab kegagalan dipelajari lalu diperbaiki pada pertanyaan yang sama, jadi angka dev cenderung terlalu optimistis. Holdout adalah perkiraan yang lebih jujur.

### 4.5 G5: biaya Apify

Protokol: 4 skenario (id dan en, masing-masing 3 dan 5 halaman) x 50 run, mode `urls` dengan halaman korpus yang berputar, biaya dari `usageTotalUsd` yang diambil setelah angka stabil.

**Putaran 1: 512 MB, kode sebelum perbaikan (200 run).** 200/200 sukses. Biaya median 0,00014 sampai 0,00017 USD, tetapi p95 sampai 0,00103 USD dan maksimum 0,00162 USD; durasi p95 sampai 34,8 detik; puncak memori 446 MB (87% batas); 9 dari 700 halaman hilang. Aturan "margin p95 ≥ 1,5 kali" gagal (0,51 kali).

**Putaran diagnosa (skenario `berat3`, tiga halaman terberat per run, 20 run per pengaturan, dengan pelacak waktu):**

| Memori | Durasi terlama | Puncak memori | Biaya median | Biaya p95 | Biaya maksimum |
|---|---|---|---|---|---|
| 512 MB | 39,8 detik | 374 MB | 0,00020 | 0,00112 | 0,00117 |
| 1024 MB (putaran pertama, tanpa pelacak) | 25,5 detik | 315 MB | 0,00034 | 0,00048 | 0,00148 |
| 1024 MB (putaran kedua, dengan pelacak) | 19,6 detik | 339 MB | 0,00036 | 0,00115 | 0,00115 |
| 2048 MB | 9,5 detik | 389 MB | 0,00058 | 0,00093 | 0,00107 |

Pelacak menunjukkan satu penguraian memakan 8,7 detik jam dinding tetapi hanya 1,2 detik CPU: proses menunggu giliran CPU. Pada memori kecil, Apify memberi pecahan inti CPU (512 MB sekitar seperdelapan inti), dan CPU kadang tidak tersedia. Run yang lambat bukan karena isi halaman. Pada 1024 MB, satu dari dua run lambat berasal dari penyalaan kontainer (12,7 detik, di luar kendali kita).

**Aturan memori (ditulis sebelum putaran kedua):** memori terkecil di antara 1024 dan 2048 MB dengan durasi terlama ≤ 25 detik, puncak memori ≤ 70% batas, dan biaya maksimum ≤ 0,0025 USD. Pada putaran kedua, 1024 MB memenuhi ketiganya, jadi **1024 MB**. Catatan jujur: pada putaran pertama durasi terlama 1024 MB adalah 25,5 detik, melebihi batas 0,5 detik; aturan baru ditetapkan setelah itu dan dinilai pada putaran kedua. Dua sampel (20 run masing-masing) menunjukkan ekor lambat masih mungkin terjadi di 1024 MB (satu atau dua run per 20 mendekati 20 detik).

**Putaran akhir: 1024 MB, kode terbaru, 200 run:**

| Skenario | Sukses | Halaman terbaca | Durasi median / p95 (detik) | Memori maks median / maks (MB) | Biaya median | Biaya p95 | Biaya maks (USD) |
|---|---|---|---|---|---|---|---|
| id3 | 50/50 | 3,00 dari 3 | 3,16 / 9,30 | 152 / 336 | 0,00024 | 0,00058 | 0,00134 |
| id5 | 50/50 | 5,00 dari 5 | 3,37 / 9,10 | 205 / 315 | 0,00025 | 0,00057 | 0,00135 |
| en3 | 50/50 | 3,00 dari 3 | 3,38 / 6,98 | 202 / 326 | 0,00025 | 0,00045 | 0,00059 |
| en5 | 50/50 | 5,00 dari 5 | 4,48 / 7,43 | 268 / 343 | 0,00031 | 0,00048 | 0,00095 |

- 800 dari 800 halaman terbaca (putaran 1: 9 dari 700 hilang).
- Aturan arsitektur: harga = 3 x median termahal = **0,000934 USD**; margin p95 = **1,61 kali** (syarat 1,5 kali): **lulus**.
- Harga roadmap **0,005 USD** = 16,1 kali median dan 8,6 kali p95; 3,7 kali biaya maksimum yang pernah teramati (0,00135 USD), sebelum komisi platform.
- Memori tertinggi 343 MB dari 1024 MB (33,5%).

**Yang belum ditetapkan:** harga event `research-package` belum dipasang di Console. Keputusan harga akhir ada pada Anda, dan komisi Apify harus dicek di Console saat memasangnya.

### 4.6 G6: keamanan dan ketahanan

**Suite SSRF (semua harus ditolak):** 57 uji, lulus.
- `ssrf.test.ts` (40): skema `file`, `ftp`, `gopher`, `data`, `javascript`; `localhost` dan variannya; loopback dan bentuk angka alternatif (desimal, oktal, heksadesimal, `127.1`); IPv6 loopback dan IPv4 yang dipetakan ke IPv6; 10/8, 172.16/12, 192.168/16, 169.254.169.254, CGNAT 100.64/10, multicast, broadcast; kredensial di alamat; port selain 80 dan 443; hasil DNS yang menunjuk ke IP privat, campuran publik dan privat, serta IPv6 loopback (resolver DNS dipalsukan).
- `ssrf-redirect.test.ts` (17): pengalihan dari host publik ke 16 tujuan terlarang ditolak **sebelum permintaan dikirim** (dibuktikan dengan koneksi nyata diputus), plus satu uji pengalihan berantai yang sah.

**Uji ketahanan:**
- Server yang tidak pernah menjawab: `research` selesai dalam batas waktu (status `failed`, `TIMEOUT`).
- Aliran data tanpa akhir: dipotong di batas ukuran dalam beberapa detik.
- 1.000 panggilan `research` berurutan ke server lokal (satu halaman sekitar 140 KB, masing-masing membuat dan menutup `SafeFetcher`): 0 kegagalan, 60 ms per iterasi. RSS 222 MB (iterasi 100) menjadi 229 MB (iterasi 1000); setelah pemanasan, pertumbuhan 1,8 MB pada pengukuran pertama dan 1,0 MB pada pengulangan. Heap naik sekitar 0,6 MB per 1000 iterasi; memori eksternal dan buffer datar.
- **Batas yang ditetapkan dari hasil pertama:** pertumbuhan RSS setelah pemanasan tidak boleh melebihi **10 MB** (`npm run ketahanan -- --batas-mb=10`).
- Lingkungan: Node 22.23.5 (lingkungan saya) dan Node 24.22.2 (Codespace, dijalankan pengguna).
- **Konfirmasi Node 24:** 0 kegagalan, 73 ms per iterasi. RSS 390,8 MB (iterasi 100) menjadi 410,8 MB (iterasi 1000); pertumbuhan setelah pemanasan 3,3 MB (kemiringan 3,8 MB per 1000 iterasi), heap turun 1,0 MB per 1000 iterasi, memori eksternal datar. Lulus batas 10 MB. Catatan: tingkat RSS di Node 24 sekitar dua kali Node 22 (heap sama, sekitar 44 MB; eksternal 8,5 MB lawan 3,9 MB). Selisih tingkat dasar itu tidak dijelaskan, tetapi datar setelah pemanasan sehingga bukan kebocoran. Puncak memori Actor nyata (Node 24 di Apify) tetap 343 MB pada 200 run.

---

## 5. Temuan dan cacat yang ditemukan oleh pengukuran

| No | Temuan | Ditemukan oleh | Status |
|---|---|---|---|
| 1 | Menutup isi respons undici memicu `AbortError` tak tertangkap yang bisa menjatuhkan proses | Uji | Diperbaiki |
| 2 | Pemotongan isi di batas ukuran salah dipetakan menjadi `TIMEOUT` | Uji | Diperbaiki |
| 3 | Pemeriksaan robots.txt menyamarkan alamat terlarang sebagai `robots_disallowed` | Uji stdio | Diperbaiki |
| 4 | Skema masukan Actor tanpa `editor` pada satu bidang | `apify validate-schema` | Diperbaiki |
| 5 | `NODE_ENV=production` di image Apify melewati devDependencies sehingga build gagal | Log build Apify | Diperbaiki (`npm ci --include=dev`) |
| 6 | Judul potongan tercemar markup tautan dan alamat | Diagnosa korpus | Diperbaiki |
| 7 | Pembuangan duplikat **antar halaman** menghapus satu-satunya potongan halaman (kasus Badak jawa; 7 dari 9 halaman hilang di putaran 1) | Data G5 | Diperbaiki; dibuktikan di Apify (3/3 halaman) |
| 8 | Batas waktu `timeout_ms` tidak ditegakkan saat penguraian halaman besar | Data G5 | Diperbaiki; ada uji otomatis |
| 9 | Run lambat acak pada memori kecil karena kekurangan CPU | Pelacak waktu | Dimitigasi: memori 1024 MB |
| 10 | Uji server MCP stdio rapuh (jeda tetap) | Kegagalan sesekali | Diperbaiki (menunggu jawaban nyata) |
| 11 | 45% token halaman Inggris berada di bagian rujukan; hampir separuh token adalah URL di dalam tautan | Diagnosa korpus | Rujukan dibuang; tautan jadi teks ditunda |

Pelajaran: tiga cacat nyata (7, 8, 9) hanya terlihat dari pengukuran biaya pada Apify, bukan dari uji otomatis. Pengukuran G5 berguna sebagai uji mutu, tidak hanya uji biaya.

---

## 6. Keputusan yang ditunda dan masalah terbuka

### 6.1 Ditunda ke v1.1

| Hal | Alasan |
|---|---|
| Tautan jadi teks di keluaran (opsi masukan, misalnya `links: "text"`) | Hemat 46% token (median halaman 20.032 menjadi 10.887) tetapi gagal aturan keputusan dengan selisih 1 pertanyaan; ukur ulang dengan korpus lebih besar |
| Stemming ringan | Gagal aturan; tinjau ulang dengan korpus lebih besar |
| Pengganti pembersih (Trafilatura) | Butuh teks acuan; tidak ada bukti masalah |
| Perbandingan dengan Tavily, Firecrawl, Jina (arsitektur 11.5) | Belum dikerjakan |
| `ignore_patterns` untuk `content_hash` | Halaman dengan tanggal atau penghitung dinamis akan selalu ditandai berubah |
| Mode MCP lewat HTTP, cache, mode browser, proxy | Di luar cakupan v1.0 |
| Ukur biaya mode pencarian (dengan Tavily) | Pengukuran biaya hanya mode `urls` |

### 6.2 Masalah terbuka yang menentukan rilis

**Key penyedia pencarian di jalur MCP.** Di jalur MCP, argumen tool diisi oleh model; kolom `tavily_api_key` tidak boleh dipakai di sana. Belum diverifikasi apakah kolom rahasia tampil di skema tool MCP. Mode `urls` aman tanpa key; mode pencarian aman lewat modul Apify di Make atau node HTTP di n8n. Pilihan solusi (belum diputuskan): Task Apify dengan masukan tersimpan, atau mengembalikan penyedia tanpa key (bertentangan dengan roadmap Bagian 3.1), atau mendokumentasikan batasan.

---

## 7. Status butir terbuka (arsitektur Bagian 15)

| No | Butir | Status |
|---|---|---|
| 1 | Nama proyek | **Selesai:** SumberCap. Akun GitHub dan Apify terpakai. Nama npm belum direservasi; pemeriksaan merek (DJKI) dan domain belum dilakukan |
| 2 | TypeScript 6.0.3 atau 7.0.2 | **Selesai:** 6.0.3 |
| 3 | robots.txt di Apify | **Selesai:** dipatuhi |
| 4 | Bentuk `content_hash` | **Selesai** untuk v1.0 (Bagian 3); pengabaian bagian dinamis ditunda |
| 5 | `cost_usd` lokal | **Selesai:** `null` |
| 6 | `read_pages` | **Selesai:** digabung |
| 7 | Harga event Apify | **Data tersedia** (Bagian 4.5); belum dipasang di Console |
| 8 | Stemming Indonesia | **Selesai:** daftar kata umum Indonesia dan Inggris dipakai; stemming tidak |
| 9 | Mode browser v1.1 | Belum dibahas |
| 10 | Node n8n dan aplikasi Make | Belum; G2 memakai node HTTP, MCP Client, dan modul Apify bawaan |
| 11 | Penegakan kebijakan penggunaan di Apify | **Sebagian:** robots, penjaga SSRF, dan teks kebijakan di README; mekanisme penegakan belum dibahas |
| 12 | Cache disk | Ditunda |
| 13 | Key penyedia di Apify | **Sebagian:** bidang rahasia berfungsi; masalah jalur MCP terbuka (Bagian 6.2) |
| 14 | Kebijakan versi dan dukungan | Belum diputuskan |
| 15 | Nama paket npm | **Selesai:** `sumbercap`, tanpa scope; belum diterbitkan |

---

## 8. Klaim yang boleh dan belum boleh

**Boleh (didukung angka di laporan ini, dengan batasannya):**
- Penjaga SSRF menolak 16 tujuan pengalihan terlarang dan 35 bentuk alamat terlarang pada suite uji.
- Dalam 1.000 panggilan berurutan ke server lokal tidak ada kegagalan dan pertumbuhan memori kecil.
- Pada korpus uji (Wikipedia dan dokumentasi), biaya platform per run pada 1024 MB berada di kisaran 0,0002 sampai 0,0003 USD, p95 di bawah 0,0006 USD.
- Pada 40 pertanyaan faktual pendek, fakta jawaban ada di keluaran pada 38 dari 40 pertanyaan dengan anggaran 3000 token.

**Belum boleh:**
- "Menghemat biaya AI" atau "konteks lebih ringan dari alat lain" (belum ada perbandingan).
- "Akurasi 95%" atau persentase serupa (sampel 40, satu pertanyaan = 2,5 poin).
- Klaim apa pun tentang halaman berita, forum, toko online, atau situs yang memakai pelindung anti-bot.
- "Batas biaya keras" tanpa keterangan: batasnya adalah batas biaya per run milik Apify, bukan batas seluruh tagihan pengguna, dan SumberCap berhenti dengan hasil sebagian saat batas tercapai.
- Klaim yang mengandalkan hasil G2 T1 (dilaporkan pengguna, tidak diverifikasi langsung).

---

## 9. Batasan pengukuran

- Korpus homogen (ensiklopedia dan dokumentasi). Berita, forum, dan e-commerce belum ada.
- Pengukuran biaya: 50 run per skenario, berurutan (bukan paralel), satu waktu, satu wilayah, hanya Wikipedia sebagai sumber, mode `urls`. Ekor lambat dari platform (penyalaan kontainer 12,7 detik teramati sekali) di luar kendali kita.
- Fakta jawaban ditulis dari ingatan (divalidasi otomatis terhadap halaman). Pertanyaan faktual pendek lebih mudah daripada pertanyaan analitis.
- Set pengembangan sudah dipakai menyetel; set holdout hanya 20 pertanyaan.
- Uji ketahanan 1.000 iterasi memakai satu halaman sintetis (sekitar 140 KB) dan server lokal; dikonfirmasi pada Node 22 dan Node 24, tetapi tidak mencakup situs nyata yang lambat atau berubah-ubah.
- Komisi platform Apify pada harga yang akan dipasang belum dihitung.

---

## 10. Risiko yang masih terbuka

1. Key penyedia di jalur MCP (Bagian 6.2).
2. Pohon dependensi `apify` membawa paket dengan metadata lisensi bermasalah (tiga pengecualian terdokumentasi) dan rantai panjang; risiko rantai pasokan lebih besar di Actor daripada di paket npm.
3. Situs dengan pelindung anti-bot atau pembatasan laju (halaman dilaporkan sebagai `failed` atau `blocked`; belum diukur).
4. Satu pengelola; tidak ada penguji eksternal (dijadwalkan minggu 5 sampai 6 menurut roadmap).
5. `content_hash` memasukkan alamat tautan, sehingga perubahan hanya pada URL tautan menandai halaman berubah.

---

## 11. Pekerjaan berikutnya untuk v1.0

Menurut definisi selesai arsitektur (Bagian 14.3), yang **belum** dikerjakan:

1. Lima template alur (n8n dan Make) dengan ekspor di `examples/`.
2. Dokumentasi pemasangan lima menit dalam bahasa Inggris dan Indonesia (README sudah ada; panduan pemasangan lengkap belum).
3. CI GitHub Actions (matriks Node 22 dan 24; langkah `npm ci`, type-check, uji, aturan `core` tidak mengimpor `apify` atau MCP, audit lisensi).
4. Penerbitan npm dengan provenance (sekaligus mereservasi nama `sumbercap`).
5. Pasang harga event `research-package` di Console Apify dan periksa komisi; terbitkan Actor di Apify Store.
6. Putuskan solusi key penyedia di jalur MCP (Bagian 6.2) dan kebijakan versi (butir 14).
7. Cari penguji eksternal (roadmap: minggu 5 sampai 6).
8. Perbandingan dengan Tavily, Firecrawl, Jina (arsitektur 11.5) sebelum klaim "menghemat biaya AI".

---

## Lampiran A: perintah untuk mengulang pengukuran

```bash
npm ci && npm run check                       # build, typecheck, 115 uji, audit dependensi
npm run ketahanan -- --batas-mb=10            # G6: 1.000 iterasi, pertumbuhan memori
npm run korpus:ambil && npm run korpus:semua  # G4: unduh korpus, ukur dua set pertanyaan
apify push                                    # unggah Actor (butuh login)
npm run biaya:ukur -- --run=50 --memori=1024 --keluaran=final-m1024.json   # G5: butuh APIFY_TOKEN
node bench/harness/rinci-biaya.mjs --berkas=final-m1024.json               # diagnosa ekor biaya
```

## Lampiran B: berkas hasil mentah

- `bench/hasil/korpus-*-questions.json` dan `korpus-*-questions-holdout.json`: G4
- `bench/hasil/biaya-*-m512.json`, `berat-t2-m1024.json`, `berat-t2-m2048.json`, `badak-m1024.json`, `final-m1024.json`: G5
- `docs/keputusan-g3.md`, `docs/g1-kontrak.md`, `docs/g2-uji-manual.md`, `docs/g5-ukur-biaya.md`: dokumen pendukung
