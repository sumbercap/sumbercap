import { describe, expect, it } from "vitest";
import { InputSchema, resolveInput } from "../src/core/schema.js";

describe("skema masukan G1", () => {
  it("menerapkan bawaan", () => {
    const r = resolveInput(InputSchema.parse({ query: "harga beras" }));
    expect(r).toMatchObject({ max_pages: 3, max_searches: 1, max_tokens_out: 3000, timeout_ms: 20000, provider: "auto", language: "auto", output: "chunks", urls: [] });
  });
  it("max_pages bawaan mengikuti jumlah urls", () => {
    const r = resolveInput(InputSchema.parse({ urls: ["https://a.id/1", "https://a.id/2", "https://a.id/3", "https://a.id/4"] }));
    expect(r.max_pages).toBe(4);
  });
  it("menolak masukan tanpa query dan urls", () => {
    expect(InputSchema.safeParse({}).success).toBe(false);
  });
  it("menolak urls melebihi max_pages yang diisi", () => {
    expect(InputSchema.safeParse({ urls: ["https://a.id/1", "https://a.id/2"], max_pages: 1 }).success).toBe(false);
  });
  it("menolak lebih dari 5 urls, alamat rusak, dan angka di luar rentang", () => {
    expect(InputSchema.safeParse({ urls: Array.from({ length: 6 }, (_, i) => `https://a.id/${i}`) }).success).toBe(false);
    expect(InputSchema.safeParse({ urls: ["bukan url"] }).success).toBe(false);
    expect(InputSchema.safeParse({ query: "x", max_pages: 6 }).success).toBe(false);
    expect(InputSchema.safeParse({ query: "x", max_tokens_out: 100 }).success).toBe(false);
    expect(InputSchema.safeParse({ query: "x", timeout_ms: 60000 }).success).toBe(false);
  });
  it("tidak punya bidang max_cost_usd, country, freshness (keputusan G1)", () => {
    const shape = Object.keys((InputSchema as unknown as { shape?: object }).shape ?? {});
    for (const k of ["max_cost_usd", "country", "freshness"]) expect(shape).not.toContain(k);
  });
  it("memvalidasi format previous_hash", () => {
    expect(InputSchema.safeParse({ query: "x", previous_hash: "abc" }).success).toBe(false);
    expect(InputSchema.safeParse({ query: "x", previous_hash: `sha256:${"a".repeat(64)}` }).success).toBe(true);
  });
});
