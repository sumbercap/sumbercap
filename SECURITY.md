# Kebijakan keamanan

## Melaporkan kerentanan

Gunakan fitur **Report a vulnerability** pada tab **Security** repositori ini (pelaporan privat GitHub). Jangan membuka isu publik untuk kerentanan. Sertakan langkah reproduksi, versi, dan dampaknya.

Perkiraan waktu: konfirmasi diterima dalam 7 hari. Proyek ini dikelola satu orang, jadi tidak ada jaminan waktu perbaikan.

## Cakupan yang paling relevan

- Pelolosan penjaga SSRF di `SafeFetcher` (akses ke alamat privat, loopback, link-local, metadata cloud, atau skema selain http dan https).
- Pelolosan batas ukuran atau waktu yang memungkinkan penghabisan sumber daya.
- Kebocoran key penyedia (Tavily) ke keluaran, log, atau pesan galat.
- Kerentanan pada dependensi yang terkunci di `package-lock.json`.

## Di luar cakupan

- Isi halaman web yang berisi instruksi jahat (prompt injection). SumberCap menandai isinya sebagai tidak tepercaya lewat `notice`, tetapi tidak dapat menyaring instruksi di dalam teks. Penanganannya ada di sisi aplikasi pemakai.
- Ketersediaan situs sumber atau penyedia pencarian.

## Versi yang didukung

Belum ada rilis. Setelah rilis pertama, hanya versi terbaru yang menerima perbaikan keamanan.
