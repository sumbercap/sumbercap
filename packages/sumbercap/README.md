# sumbercap

> **Pra-rilis (0.1.x, tag `next`).** Dipasang dengan `sumbercap@next`. / **Pre-release (0.1.x, `next` tag).** Install with `sumbercap@next`.

**ID.** Alat gratis dan open source untuk AI agent dan alur otomasi: satu panggilan mencari di web (atau membaca alamat yang Anda berikan), mengunduh halaman dengan aman, membersihkannya menjadi markdown, memilih potongan paling relevan sesuai batas token, dan mengembalikannya **beserta sumbernya**. Butuh Node.js 22.12 atau lebih baru.

**EN.** A free, open-source tool for AI agents and automation flows: one call searches the web (or reads URLs you give it), fetches pages safely, cleans them into markdown, selects the most relevant chunks within a token budget, and returns them **with their sources**. Requires Node.js 22.12 or newer.

## Mulai cepat / Quick start

```bash
# Baca satu halaman tanpa pencarian (tanpa key) / read one page, no search, no key
npx sumbercap@next read https://id.wikipedia.org/wiki/Beras --query "asal usul beras" --max-tokens 800

# Cari lalu baca (key Tavily gratis di tavily.com) / search then read
TAVILY_API_KEY=tvly-... npx sumbercap@next research "kenapa harga beras naik" --json
```

## Server MCP (stdio)

```json
{
  "mcpServers": {
    "sumbercap": {
      "command": "npx",
      "args": ["-y", "sumbercap@next", "serve", "--stdio"],
      "env": { "TAVILY_API_KEY": "tvly-..." }
    }
  }
}
```

## Keamanan dan batas / Safety and limits

- Isi web **tidak tepercaya**; setiap keluaran membawa `notice`. / Web content is untrusted; every output carries a `notice`.
- Penjaga SSRF, robots.txt dipatuhi, badan halaman maksimal 2 MB, hanya port 80 dan 443. / SSRF guard, robots.txt obeyed, 2 MB body cap, ports 80 and 443 only.
- Tidak menjalankan JavaScript, tidak login, tidak memakai proxy, tidak menyimpan cache. / No JavaScript execution, no login, no proxy, no cache.

Dokumentasi lengkap, kontrak masukan dan keluaran, serta angka terukur dan batasannya: https://github.com/sumbercap/sumbercap#readme
Laporan kerentanan / vulnerability reports: https://github.com/sumbercap/sumbercap/security

## Lisensi / License

Apache-2.0
