import { MockAgent } from "undici";
import { afterEach, describe, expect, it } from "vitest";
import { SafeFetcher } from "../src/core/safe-fetch.js";

/** Pengalihan dari host publik ke tujuan terlarang. MockAgent memutus koneksi nyata: bila pemeriksaan
 *  tidak terjadi SEBELUM permintaan, galatnya akan FETCH_FAILED (tidak ada tiruan), bukan BLOCKED_URL. */
let mock: MockAgent;
afterEach(async () => { await mock?.close(); });

function siapkan(lokasi: string): SafeFetcher {
  mock = new MockAgent();
  mock.disableNetConnect();
  mock.get("http://publik.example").intercept({ path: "/", method: "GET" }).reply(302, "", { headers: { location: lokasi } });
  return new SafeFetcher({ dispatcher: mock, allowedPorts: [80, 443] });
}

const TUJUAN_TERLARANG = [
  "http://10.0.0.5/rahasia", "http://192.168.0.1/", "http://127.0.0.1/", "http://169.254.169.254/latest/meta-data/",
  "http://100.64.0.1/", "http://[::1]/", "http://[::ffff:127.0.0.1]/", "http://2130706433/", "http://0x7f.0.0.1/",
  "http://localhost/", "file:///etc/passwd", "gopher://publik.example/_x", "ftp://publik.example/x",
  "http://user:sandi@publik.example/", "http://publik.example:22/", "http://[fd00:ec2::254]/",
];

describe("pengalihan ke tujuan terlarang ditolak sebelum permintaan dikirim", () => {
  for (const t of TUJUAN_TERLARANG) {
    it(`302 -> ${t}`, async () => {
      const f = siapkan(t);
      await expect(f.fetchPage("http://publik.example/")).rejects.toMatchObject({ code: "BLOCKED_URL" });
    });
  }
  it("pengalihan relatif dan berantai ke tujuan sah berhasil", async () => {
    mock = new MockAgent();
    mock.disableNetConnect();
    const pool = mock.get("http://publik.example");
    pool.intercept({ path: "/", method: "GET" }).reply(301, "", { headers: { location: "/dua" } });
    pool.intercept({ path: "/dua", method: "GET" }).reply(302, "", { headers: { location: "http://publik.example/tiga" } });
    pool.intercept({ path: "/tiga", method: "GET" }).reply(200, "<html><body>selesai</body></html>", { headers: { "content-type": "text/html" } });
    const f = new SafeFetcher({ dispatcher: mock });
    const p = await f.fetchPage("http://publik.example/");
    expect(p.finalUrl).toBe("http://publik.example/tiga");
    expect(p.body).toContain("selesai");
  });
});
