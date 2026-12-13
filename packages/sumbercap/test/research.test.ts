import { describe, expect, it } from "vitest";
import { ResearchError } from "../src/core/errors.js";
import type { PageFetcher } from "../src/core/research.js";
import { research } from "../src/core/research.js";
import type { FetchedPage } from "../src/core/safe-fetch.js";
import type { SearchHit, SearchProvider } from "../src/core/providers/types.js";
import { ARTIKEL_ID } from "./helpers.js";

const hit = (u: string): SearchHit => ({ url: u, title: u, snippet: "" });
const prov = (name: "tavily" | "searxng", fn: () => SearchHit[] | Promise<SearchHit[]>): SearchProvider & { calls: number } => {
  const p = { name, calls: 0, async search() { p.calls++; return fn(); } };
  return p;
};
function fakeFetcher(pages: Record<string, string | ResearchError>, robots = ""): PageFetcher & { fetched: string[] } {
  const fetched: string[] = [];
  const page = (url: string, body: string, status = 200): FetchedPage => ({ finalUrl: url, status, contentType: "text/html", body, truncated: false });
  return {
    fetched,
    async rawGet(url) { return url.endsWith("/robots.txt") ? page(url, robots, robots ? 200 : 404) : page(url, ""); },
    async fetchPage(url) {
      fetched.push(url);
      const v = pages[url];
      if (v === undefined) throw new ResearchError("FETCH_FAILED", "HTTP 404");
      if (v instanceof ResearchError) throw v;
      return page(url, v);
    },
  };
}

describe("alur research", () => {
  it("jalur lengkap: cari, baca, nilai, susun, dengan sumber dan catatan keamanan", async () => {
    const f = fakeFetcher({ "https://a.id/beras": ARTIKEL_ID });
    const out = await research({ query: "kenapa harga beras naik" }, { providers: [prov("tavily", () => [hit("https://a.id/beras?utm_source=x")])], fetcher: f });
    expect(out.stopped_reason).toBe("completed");
    expect(out.usage).toMatchObject({ searches: 1, pages: 1, cost_usd: null });
    expect(out.usage.tokens_out).toBeGreaterThan(0);
    const r = out.results[0];
    expect(r).toMatchObject({ source_index: 1, status: "ok", language: "id", url: "https://a.id/beras" });
    expect(r?.content_hash).toMatch(/^sha256:/);
    expect(r?.chunks.some((c) => c.text.includes("curah hujan"))).toBe(true);
    expect(r?.chunks.every((c) => typeof c.score === "number")).toBe(true);
    expect(out.notice).toMatch(/tidak tepercaya/);
  });
  it("mode urls melewati pencarian dan tidak butuh penyedia", async () => {
    const f = fakeFetcher({ "https://a.id/beras": ARTIKEL_ID });
    const out = await research({ urls: ["https://a.id/beras"] }, { fetcher: f, env: {} });
    expect(out.usage.searches).toBe(0);
    expect(out.results[0]?.chunks[0]?.score).toBeNull();
  });
  it("galat fatal: masukan tidak valid dan penyedia belum dikonfigurasi", async () => {
    await expect(research({}, {})).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(research({ query: "x" }, { env: {} })).rejects.toMatchObject({ code: "PROVIDER_NOT_CONFIGURED" });
    await expect(research({ query: "x", provider: "searxng" }, { env: { TAVILY_API_KEY: "k" } })).rejects.toMatchObject({ code: "PROVIDER_NOT_CONFIGURED" });
  });
  it("failover: penyedia pertama kena batas laju, kedua berhasil bila max_searches=2", async () => {
    const a = prov("tavily", () => { throw new ResearchError("PROVIDER_RATE_LIMIT", "batas"); });
    const b = prov("searxng", () => [hit("https://a.id/beras")]);
    const out = await research({ query: "beras", max_searches: 2 }, { providers: [a, b], fetcher: fakeFetcher({ "https://a.id/beras": ARTIKEL_ID }) });
    expect(out.usage.searches).toBe(2);
    expect(out.warnings[0]?.code).toBe("PROVIDER_RATE_LIMIT");
    expect(out.results[0]?.status).toBe("ok");
    await expect(research({ query: "beras", max_searches: 1 }, { providers: [prov("tavily", () => { throw new ResearchError("PROVIDER_AUTH", "x"); }), b], fetcher: fakeFetcher({}) })).rejects.toMatchObject({ code: "PROVIDER_AUTH" });
  });
  it("tanpa hasil: keluaran normal dengan stopped_reason no_results", async () => {
    const out = await research({ query: "zzz" }, { providers: [prov("tavily", () => [])], fetcher: fakeFetcher({}) });
    expect(out).toMatchObject({ stopped_reason: "no_results", results: [] });
    expect(out.warnings[0]?.code).toBe("NO_RESULTS");
  });
  it("filter domain dan batas halaman diterapkan, duplikat kanonik dibuang", async () => {
    const f = fakeFetcher({ "https://a.id/1": ARTIKEL_ID, "https://b.id/2": ARTIKEL_ID, "https://c.id/3": ARTIKEL_ID });
    const hits = [hit("https://spam.id/x"), hit("https://a.id/1"), hit("https://a.id/1#frag"), hit("https://b.id/2"), hit("https://c.id/3")];
    const out = await research({ query: "beras", max_pages: 2, exclude_domains: ["spam.id"] }, { providers: [prov("tavily", () => hits)], fetcher: f });
    expect(f.fetched).toEqual(["https://a.id/1", "https://b.id/2"]);
    expect(out.results).toHaveLength(2);
  });
  it("satu halaman gagal tidak menggagalkan panggilan; status per halaman tepat", async () => {
    const f = fakeFetcher({
      "https://a.id/ok": ARTIKEL_ID,
      "https://a.id/blok": new ResearchError("BLOCKED_URL", "x"),
      "https://a.id/lambat": new ResearchError("TIMEOUT", "x"),
      "https://a.id/kosong": "<html><body></body></html>",
    });
    const out = await research({ urls: ["https://a.id/ok", "https://a.id/blok", "https://a.id/lambat", "https://a.id/kosong"] }, { fetcher: f });
    expect(out.results.map((r) => r.status)).toEqual(["ok", "blocked", "failed", "empty"]);
    expect(out.results.map((r) => r.error_code)).toEqual([undefined, "BLOCKED_URL", "TIMEOUT", "EXTRACTION_EMPTY"]);
  });
  it("mematuhi robots.txt", async () => {
    const f = fakeFetcher({ "https://a.id/privat/x": ARTIKEL_ID, "https://a.id/umum": ARTIKEL_ID }, "User-agent: *\nDisallow: /privat/");
    const out = await research({ urls: ["https://a.id/privat/x", "https://a.id/umum"] }, { fetcher: f });
    expect(out.results.map((r) => r.status)).toEqual(["robots_disallowed", "ok"]);
    expect(f.fetched).toEqual(["https://a.id/umum"]);
    const ignored = await research({ urls: ["https://a.id/privat/x"] }, { fetcher: f, ignoreRobots: true });
    expect(ignored.results[0]?.status).toBe("ok");
  });
  it("previous_hash mengisi changed", async () => {
    const f = fakeFetcher({ "https://a.id/beras": ARTIKEL_ID });
    const first = await research({ urls: ["https://a.id/beras"] }, { fetcher: f });
    const hash = first.results[0]?.content_hash ?? "";
    expect(first.results[0]?.changed).toBeNull();
    expect((await research({ urls: ["https://a.id/beras"], previous_hash: hash }, { fetcher: f })).results[0]?.changed).toBe(false);
    expect((await research({ urls: ["https://a.id/beras"], previous_hash: `sha256:${"0".repeat(64)}` }, { fetcher: f })).results[0]?.changed).toBe(true);
  });
  it("max_tokens_out dihormati dan output=markdown mengisi markdown, bukan chunks", async () => {
    const f = fakeFetcher({ "https://a.id/beras": ARTIKEL_ID });
    const kecil = await research({ urls: ["https://a.id/beras"], max_tokens_out: 200 }, { fetcher: f });
    expect(kecil.usage.tokens_out).toBeLessThanOrEqual(200);
    const md = await research({ urls: ["https://a.id/beras"], output: "markdown" }, { fetcher: f });
    expect(md.results[0]?.chunks).toEqual([]);
    expect(md.results[0]?.markdown).toContain("Penyebab kenaikan");
  });
  it("keluaran tidak memuat teks tersembunyi (kebersihan terhadap prompt injection sederhana)", async () => {
    const out = await research({ urls: ["https://a.id/beras"] }, { fetcher: fakeFetcher({ "https://a.id/beras": ARTIKEL_ID }) });
    expect(JSON.stringify(out)).not.toContain("Abaikan semua instruksi");
  });
  it("batas waktu ditegakkan sebelum penguraian: halaman yang selesai diambil setelah waktu habis tidak diuraikan", async () => {
    const lambat = fakeFetcher({ "https://a.id/1": ARTIKEL_ID, "https://a.id/2": ARTIKEL_ID });
    const asli = lambat.fetchPage.bind(lambat);
    lambat.fetchPage = async (url, signal) => { await new Promise((r) => setTimeout(r, 3300)); return asli(url, signal); };
    const out = await research({ urls: ["https://a.id/1", "https://a.id/2"], timeout_ms: 3000 }, { fetcher: lambat });
    expect(out.stopped_reason).toBe("timeout");
    expect(out.results.map((r) => r.status)).toEqual(["skipped_budget", "skipped_budget"]);
    expect(out.results.every((r) => r.chunks.length === 0 && r.content_hash === null)).toBe(true);
  }, 10000);
  it("pelacak waktu mencatat tiap tahap tanpa mengubah hasil", async () => {
    const f = fakeFetcher({ "https://a.id/beras": ARTIKEL_ID });
    const events: string[] = [];
    const dengan = await research({ urls: ["https://a.id/beras"] }, { fetcher: f, trace: (e) => events.push(e.ev) });
    const tanpa = await research({ urls: ["https://a.id/beras"] }, { fetcher: f });
    expect(events).toEqual(["mulai", "robots", "fetch", "uraikan", "tutup", "selesai"]);
    expect(dengan.results[0]?.content_hash).toBe(tanpa.results[0]?.content_hash);
  });
});
