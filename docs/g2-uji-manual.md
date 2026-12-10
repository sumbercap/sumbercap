# G2: panduan uji manual (di Codespaces dan Apify)

Tujuan G2: satu pertanyaan dari n8n dan Make menghasilkan keluaran. Bagian 1 sampai 4 membuktikan Actor berjalan di Apify. Bagian 5 sampai 6 membuktikan n8n dan Make bisa memanggilnya. **Catat setiap hasil di tabel Bagian 7**; tabel itu menjadi bahan laporan G6.

## 1. Perbarui repositori

Di terminal Codespace (folder `/workspaces/sumbercap`):

```bash
unzip -o sumbercap-g2-repo.zip
rm sumbercap-g2-repo.zip
npm ci
npm run check
```

Yang harus muncul di akhir: `Test Files 7 passed`, `Tests 79 passed`, dan `LULUS: umur rilis dan lisensi semua paket sesuai aturan.`

## 2. Coba CLI lokal (opsional, tanpa Apify)

```bash
node packages/sumbercap/dist/cli/main.js read https://id.wikipedia.org/wiki/Beras --query "asal usul beras" --max-tokens 800
```

## 3. Unggah Actor ke Apify

```bash
cd ~
npm install -g apify-cli@1.14.0
cd /workspaces/sumbercap
read -s -p "Tempel token Apify lalu tekan Enter: " T; echo; apify login --token "$T"; unset T
apify push
```

Token: Apify Console, Settings, API & Integrations, Personal API tokens. `apify push` membangun Actor di Apify (beberapa menit) dan mencetak alamat Actor. Catat **nama pengguna Apify** Anda dari alamat itu.

## 4. Uji di Apify Console (T1)

Console, Actors, My actors, sumbercap, tab Input. Jalankan satu per satu dengan **Save and start**, lalu catat status, durasi, memori, dan biaya yang tampil di halaman run.

| Kode | Input (mode JSON) | Hasil yang diharapkan |
|---|---|---|
| T1a | `{"urls":["https://id.wikipedia.org/wiki/Beras"],"max_tokens_out":1500}` | Succeeded. Dataset 1 item, `results[0].status` = `ok`, `chunks` terisi |
| T1b | `{"query":"kenapa harga beras naik di Indonesia","tavily_api_key":"KEY_ANDA"}` | Succeeded. `usage.searches` = 1, sampai 3 halaman |
| T1c | `{"urls":["http://169.254.169.254/latest/meta-data/"]}` | Succeeded, `status` = `blocked`, `error_code` = `BLOCKED_URL` |
| T1d | `{"urls":["http://127.0.0.1/"]}` | Sama seperti T1c |
| T1e | `{}` | Failed dengan pesan `[INVALID_INPUT]` (memang diharapkan) |

Key Tavily gratis: daftar di tavily.com tanpa kartu. Kolom key bersifat rahasia (tidak tampil di log).

## 5. n8n (T2)

n8n 2.50.2 membutuhkan Node 24. Jalankan **di luar folder repositori** (`.npmrc` repositori memakai `ignore-scripts=true`, yang bisa merusak pemasangan n8n):

```bash
node -v        # harus v24.x
mkdir -p ~/n8n-uji && cd ~/n8n-uji
npx --yes n8n@2.50.2
```

Codespaces menampilkan pemberitahuan port 5678; klik **Open in Browser**. n8n meminta pembuatan akun pemilik lokal (hanya ada di codespace Anda).

Buat alur: **Manual Trigger** lalu **HTTP Request**:

- Method: `POST`
- URL: `https://api.apify.com/v2/acts/NAMA_PENGGUNA~sumbercap/run-sync-get-dataset-items`
- Authentication: Generic Credential Type, Header Auth, Name `Authorization`, Value `Bearer TOKEN_APIFY`
- Send Body: ON, Body Content Type JSON, isi: `{"urls":["https://id.wikipedia.org/wiki/Beras"]}`

Hasil yang diharapkan: satu item berisi `results[0].status` = `ok` dan potongan teks. Ekspor alur (menu tiga titik, Download) dan simpan ke `examples/n8n/` untuk dijadikan template.

## 6. Make (T3) dan n8n MCP (T4)

Dikerjakan setelah T1 dan T2 lulus; langkahnya saya tulis rinci pada sesi berikutnya.

## 7. Tabel hasil

| Kode | Lulus? | Durasi | Memori | Biaya platform | Catatan |
|---|---|---|---|---|---|
| T1a | | | | | |
| T1b | | | | | |
| T1c | | | | | |
| T1d | | | | | |
| T1e | | | | | |
| T2 | | | | | |
