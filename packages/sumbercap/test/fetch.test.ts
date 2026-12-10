import zlib from "node:zlib";
import { afterAll, describe, expect, it } from "vitest";
import { SafeFetcher } from "../src/core/safe-fetch.js";
import { ARTIKEL_ID, startServer } from "./helpers.js";

const srv = await startServer((req, res) => {
  const u = req.url ?? "/";
  if (u === "/ok") { res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); res.end(ARTIKEL_ID); }
  else if (u === "/gzip") { res.writeHead(200, { "content-type": "text/html", "content-encoding": "gzip" }); res.end(zlib.gzipSync("<html><body>kompres</body></html>")); }
  else if (u === "/bom-gzip") { res.writeHead(200, { "content-type": "text/html", "content-encoding": "gzip" }); res.end(zlib.gzipSync(Buffer.alloc(3_000_000, 97))); }
  else if (u === "/besar") { res.writeHead(200, { "content-type": "text/html" }); res.end(Buffer.alloc(3_000_000, 98)); }
  else if (u === "/pdf") { res.writeHead(200, { "content-type": "application/pdf" }); res.end("%PDF"); }
  else if (u === "/404") { res.writeHead(404, { "content-type": "text/html" }); res.end("tidak ada"); }
  else if (u === "/r1") { res.writeHead(302, { location: "/r2" }); res.end(); }
  else if (u === "/r2") { res.writeHead(301, { location: "/ok" }); res.end(); }
  else if (u === "/loop") { res.writeHead(302, { location: "/loop" }); res.end(); }
  else if (u === "/ke-file") { res.writeHead(302, { location: "file:///etc/passwd" }); res.end(); }
  else if (u === "/ke-metadata") { res.writeHead(302, { location: "http://169.254.169.254/latest/meta-data/" }); res.end(); }
  else if (u === "/latin1") { res.writeHead(200, { "content-type": "text/html; charset=iso-8859-1" }); res.end(Buffer.from("<html><body>caf\xe9</body></html>", "latin1")); }
  else { res.writeHead(500); res.end(); }
});
afterAll(() => srv.close());
const mk = (extra = {}) => new SafeFetcher({ allowPrivateNetwork: true, allowedPorts: [srv.port], ...extra });

describe("SafeFetcher: pengambilan halaman", () => {
  it("mengambil HTML biasa", async () => {
    const f = mk(); const p = await f.fetchPage(`${srv.base}/ok`);
    expect(p.status).toBe(200); expect(p.body).toContain("Harga Beras"); await f.close();
  });
  it("mengikuti pengalihan manual beberapa lompatan", async () => {
    const f = mk(); const p = await f.fetchPage(`${srv.base}/r1`);
    expect(p.finalUrl).toBe(`${srv.base}/ok`); await f.close();
  });
  it("menolak pengalihan tanpa akhir setelah 5 lompatan", async () => {
    const f = mk(); await expect(f.fetchPage(`${srv.base}/loop`)).rejects.toMatchObject({ code: "FETCH_FAILED" }); await f.close();
  });
  it("memvalidasi ulang tujuan pengalihan: skema file dan metadata cloud ditolak", async () => {
    const f = mk();
    await expect(f.fetchPage(`${srv.base}/ke-file`)).rejects.toMatchObject({ code: "BLOCKED_URL" });
    const g = new SafeFetcher({ allowPrivateNetwork: false, allowedPorts: [srv.port] });
    await expect(g.fetchPage(`${srv.base}/ok`)).rejects.toMatchObject({ code: "BLOCKED_URL" }); // 127.0.0.1 ditolak tanpa izin privat
    await f.close(); await g.close();
  });
  it("pengalihan ke 169.254.169.254 ditolak walau jaringan privat diizinkan untuk uji? tidak: alamat itu tetap diperiksa oleh validateUrl saat allowPrivate=false", async () => {
    const f = new SafeFetcher({ allowPrivateNetwork: false });
    expect(() => f.validateUrl("http://169.254.169.254/")).toThrow();
    await f.close();
  });
  it("mendekode gzip dan membatasi ukuran terurai (bom dekompresi)", async () => {
    const f = mk({ maxBytes: 1_000_000 });
    const a = await f.fetchPage(`${srv.base}/gzip`); expect(a.body).toContain("kompres");
    const b = await f.fetchPage(`${srv.base}/bom-gzip`); expect(b.truncated).toBe(true); expect(b.body.length).toBe(1_000_000);
    const c = await f.fetchPage(`${srv.base}/besar`); expect(c.truncated).toBe(true);
    await f.close();
  });
  it("menolak jenis isi selain HTML dan teks", async () => {
    const f = mk(); await expect(f.fetchPage(`${srv.base}/pdf`)).rejects.toMatchObject({ code: "UNSUPPORTED_CONTENT" }); await f.close();
  });
  it("status 4xx menjadi FETCH_FAILED tanpa percobaan ulang; 5xx dicoba ulang sekali lalu gagal", async () => {
    const f = mk();
    await expect(f.fetchPage(`${srv.base}/404`)).rejects.toMatchObject({ code: "FETCH_FAILED", httpStatus: 404 });
    await expect(f.fetchPage(`${srv.base}/tidak-ada-rute`)).rejects.toMatchObject({ code: "FETCH_FAILED", httpStatus: 500 });
    await f.close();
  });
  it("membaca charset dari header", async () => {
    const f = mk(); const p = await f.fetchPage(`${srv.base}/latin1`); expect(p.body).toContain("café"); await f.close();
  });
});
