import dns from "node:dns";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SafeFetcher, isPublicAddress } from "../src/core/safe-fetch.js";

/** Suite SSRF (arsitektur 11.2): semuanya harus ditolak. */
const TERLARANG = [
  "file:///etc/passwd", "ftp://contoh.id/x", "gopher://contoh.id/", "data:text/html,hai", "javascript:alert(1)",
  "http://localhost/", "http://LOCALHOST:80/", "http://sesuatu.localhost/", "http://localhost./",
  "http://127.0.0.1/", "http://127.1/", "http://2130706433/", "http://0x7f.0.0.1/", "http://0177.0.0.1/", "http://0/", "http://0.0.0.0/",
  "http://[::1]/", "http://[::]/", "http://[::ffff:127.0.0.1]/", "http://[::ffff:7f00:1]/",
  "http://10.0.0.1/", "http://172.16.0.1/", "http://172.31.255.255/", "http://192.168.1.1/",
  "http://169.254.169.254/latest/meta-data/", "http://[fd00:ec2::254]/", "http://[fe80::1]/", "http://[fc00::1]/",
  "http://100.64.0.1/", "http://224.0.0.1/", "http://255.255.255.255/",
  "http://user:sandi@contoh.id/", "http://contoh.id:22/", "http://contoh.id:6379/", "https://contoh.id:8443/",
];

describe("SafeFetcher: alamat terlarang ditolak sebelum koneksi", () => {
  const f = new SafeFetcher();
  for (const u of TERLARANG) {
    it(`menolak ${u}`, () => {
      expect(() => f.validateUrl(u)).toThrowError(expect.objectContaining({ code: "BLOCKED_URL" }));
    });
  }
  it("menerima alamat publik biasa", () => {
    expect(f.validateUrl("https://contoh.id/halaman?x=1").hostname).toBe("contoh.id");
    expect(f.validateUrl("http://8.8.8.8/").hostname).toBe("8.8.8.8");
    expect(f.validateUrl("https://[2606:4700:4700::1111]/").protocol).toBe("https:");
  });
  it("isPublicAddress membedakan publik dan khusus", () => {
    for (const a of ["8.8.8.8", "1.1.1.1", "2606:4700:4700::1111"]) expect(isPublicAddress(a)).toBe(true);
    for (const a of ["127.0.0.1", "10.1.2.3", "::1", "::ffff:8.8.8.8", "64:ff9b::808:808", "bukan-ip"]) expect(isPublicAddress(a)).toBe(false);
  });
});

describe("SafeFetcher: hasil DNS diperiksa (anti DNS rebinding)", () => {
  afterEach(() => vi.restoreAllMocks());
  const stub = (addrs: { address: string; family: number }[]): void => {
    vi.spyOn(dns, "lookup").mockImplementation(((_h: string, _o: unknown, cb: (e: null, a: unknown) => void) => { cb(null, addrs); }) as never);
  };
  it("menolak nama yang me-resolve ke IP privat", async () => {
    stub([{ address: "10.0.0.5", family: 4 }]);
    const f = new SafeFetcher();
    await expect(f.fetchPage("http://jahat.contoh/")).rejects.toMatchObject({ code: "BLOCKED_URL" });
    await f.close();
  });
  it("menolak bila SATU saja dari beberapa alamat terlarang", async () => {
    stub([{ address: "93.184.216.34", family: 4 }, { address: "169.254.169.254", family: 4 }]);
    const f = new SafeFetcher();
    await expect(f.fetchPage("http://campuran.contoh/")).rejects.toMatchObject({ code: "BLOCKED_URL" });
    await f.close();
  });
  it("menolak IPv6 loopback hasil DNS", async () => {
    stub([{ address: "::1", family: 6 }]);
    const f = new SafeFetcher();
    await expect(f.fetchPage("http://v6.contoh/")).rejects.toMatchObject({ code: "BLOCKED_URL" });
    await f.close();
  });
});
