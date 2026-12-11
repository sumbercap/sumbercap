# Korpus uji dan alat ukur (G4)

Isi: `corpus/urls.json` (100 halaman: 50 Indonesia, 50 Inggris), `corpus/questions.json` (20 pertanyaan dengan fakta acuan).
Salinan halaman **tidak** disimpan di Git (hak cipta); `npm run korpus:ambil` mengunduhnya ke `corpus/snapshot/`.

```bash
npm run korpus:ambil     # unduh halaman (sekitar 1 menit), ringkasan di akhir
npm run korpus:ukur      # ukur pembersih dan pemilih potongan, ringkasan di akhir
```

Aturan membaca hasil:
- Pertanyaan `tidak_valid` berarti fakta acuan tidak ada di halaman penuh; perbaiki pertanyaannya, jangan dihitung.
- Recall hanya memeriksa pipeline (pembersih, pemotong, penilai, pemilih) karena halaman acuan diberikan langsung; kualitas mesin pencari tidak diukur di sini.
- Korpus v0 hanya ensiklopedia dan dokumentasi. Berita, forum, dan toko online belum ada; angka di sini tidak boleh dipakai untuk klaim tentang "halaman web pada umumnya".
