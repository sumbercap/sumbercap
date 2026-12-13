# G5: mengukur biaya platform Apify

Protokol (arsitektur Bagian 13): 4 skenario (Indonesia dan Inggris, masing-masing 3 dan 5 halaman), 50 run per skenario, memori 512 MB. Catat `usageTotalUsd` tiap run, hitung median dan p95. Harga = 3 x median skenario termahal; margin p95 minimal 1,5x.

## Cara kerja skrip `bench/harness/ukur-biaya.mjs`

- Memanggil Actor lewat API Apify dengan masukan `urls` dari korpus (halaman tetap dan berputar), `memory=512`.
- Mode `urls` dipakai agar biaya platform terisolasi dan bisa diulang. Mode pencarian menambah waktu 1 sampai 2 detik untuk satu panggilan Tavily; itu belum diukur di sini.
- Biaya final diambil belakangan (setelah semua run selesai ditambah 15 detik), karena angka biaya baru stabil sekitar 10 detik setelah run selesai.
- Hasil mentah disimpan di `bench/hasil/biaya-<tanggal>-m512.json` dan bisa dilanjutkan bila terputus.

## Yang tidak diukur

- Biaya penyedia pencarian (Tavily), yang ditanggung pengguna dengan key sendiri.
- Proxy residential (belum dipakai).
- Komisi platform pada harga yang kita tetapkan; periksa di Console saat memasang harga.
- Run paralel dari banyak pengguna.
