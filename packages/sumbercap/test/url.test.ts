import { describe, expect, it } from "vitest";
import { canonicalizeUrl, passesDomainFilter } from "../src/core/url.js";

describe("url", () => {
  it("mengkanonikkan: host huruf kecil, tanpa fragmen dan utm_*, parameter terurut", () => {
    expect(canonicalizeUrl("HTTPS://Contoh.ID/a?b=2&utm_source=x&a=1#bagian")).toBe("https://contoh.id/a?a=1&b=2");
  });
  it("menolak skema non-http", () => {
    expect(canonicalizeUrl("ftp://contoh.id/")).toBeNull();
    expect(canonicalizeUrl("bukan url")).toBeNull();
  });
  it("filter domain mencocokkan host dan subdomain, bukan akhiran sembarang", () => {
    expect(passesDomainFilter("https://berita.contoh.id/x", ["contoh.id"], [])).toBe(true);
    expect(passesDomainFilter("https://tidakcontoh.id/x", ["contoh.id"], [])).toBe(false);
    expect(passesDomainFilter("https://contoh.id/x", [], ["contoh.id"])).toBe(false);
    expect(passesDomainFilter("https://lain.id/x", [], ["contoh.id"])).toBe(true);
    expect(passesDomainFilter("https://x.contoh.id/", ["https://www.Contoh.id/path"], [])).toBe(true);
  });
});
