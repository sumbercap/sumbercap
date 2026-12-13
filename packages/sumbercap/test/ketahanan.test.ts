import { afterAll, describe, expect, it } from "vitest";
import { research } from "../src/core/research.js";
import { SafeFetcher } from "../src/core/safe-fetch.js";
import { startServer } from "./helpers.js";

// Server yang tidak pernah menjawab dan server yang mengirim data tanpa henti.
const srv = await startServer((req, res) => {
  if (req.url === "/gantung") { req.on("close", () => undefined); return; } // tidak pernah menulis apa pun
  if (req.url === "/tak-berujung") {
    res.writeHead(200, { "content-type": "text/html" });
    const timer = setInterval(() => { if (!res.write("<p>" + "data berulang tanpa akhir ".repeat(2000) + "</p>")) return; }, 1);
    res.on("close", () => clearInterval(timer));
    return;
  }
  res.writeHead(404); res.end();
});
afterAll(() => srv.close());
const mk = (extra = {}) => new SafeFetcher({ allowPrivateNetwork: true, allowedPorts: [srv.port], ...extra });

describe("ketahanan terhadap server yang buruk", () => {
  it("server yang tidak pernah menjawab: research selesai dalam batas waktu, tidak menggantung", async () => {
    const t0 = Date.now();
    const out = await research({ urls: [`${srv.base}/gantung`], timeout_ms: 3000 }, { fetcher: mk(), ignoreRobots: true });
    const lama = Date.now() - t0;
    expect(lama).toBeLessThan(6000);
    expect(out.results[0]?.status).toBe("failed");
    expect(out.results[0]?.error_code).toBe("TIMEOUT");
  }, 15000);

  it("aliran data tanpa akhir dipotong di batas ukuran dengan cepat", async () => {
    const f = mk({ maxBytes: 1_000_000 });
    const t0 = Date.now();
    const p = await f.fetchPage(`${srv.base}/tak-berujung`);
    expect(p.truncated).toBe(true);
    expect(p.body.length).toBeLessThanOrEqual(1_000_000);
    expect(Date.now() - t0).toBeLessThan(5000);
    await f.close();
  }, 15000);
});
