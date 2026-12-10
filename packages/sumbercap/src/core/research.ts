import pLimit, { type LimitFunction } from "p-limit";
import { Budget } from "./budget.js";
import { bm25, selectChunks, splitIntoChunks, type Candidate, type RawChunk } from "./chunk.js";
import { ResearchError } from "./errors.js";
import { extractPage } from "./extract.js";
import { resolveProviders, type ProviderEnv } from "./providers/index.js";
import type { SearchHit, SearchProvider } from "./providers/types.js";
import { RobotsChecker } from "./robots.js";
import { SafeFetcher, type FetchedPage } from "./safe-fetch.js";
import { InputSchema, resolveInput } from "./schema.js";
import { NOTICE, type PageResult, type ResearchOutput, type StoppedReason, type Warning } from "./types.js";
import { canonicalizeUrl, passesDomainFilter } from "./url.js";

export interface PageFetcher {
  fetchPage(url: string, signal?: AbortSignal): Promise<FetchedPage>;
  rawGet: SafeFetcher["rawGet"];
  close?(): Promise<void>;
}

export interface ResearchDeps {
  env?: ProviderEnv;
  /** Mengganti penyedia hasil konfigurasi env (dipakai uji). */
  providers?: SearchProvider[];
  /** Mengganti SafeFetcher (dipakai uji). */
  fetcher?: PageFetcher;
  /** Hanya untuk mode lokal. Actor Apify tidak boleh memakainya. */
  ignoreRobots?: boolean;
  now?: () => Date;
}

interface Processed { result: PageResult; chunks: RawChunk[]; skippedForTime: boolean }

export async function research(raw: unknown, deps: ResearchDeps = {}): Promise<ResearchOutput> {
  const parsed = InputSchema.safeParse(raw ?? {});
  if (!parsed.success) {
    throw new ResearchError("INVALID_INPUT", parsed.error.issues.map((i) => `${i.path.join(".") || "(masukan)"}: ${i.message}`).join("; "));
  }
  const input = resolveInput(parsed.data);
  const budget = new Budget(input.max_searches, input.max_pages, input.timeout_ms);
  const signal = AbortSignal.timeout(input.timeout_ms);
  const retrievedAt = (deps.now ?? (() => new Date()))().toISOString();
  const warnings: Warning[] = [];
  let stopped: StoppedReason = "completed";

  const finish = (results: PageResult[], tokensOut: number): ResearchOutput => ({
    query: input.query ?? null,
    results,
    usage: { searches: budget.searches, pages: budget.pages, tokens_out: tokensOut, cost_usd: null, elapsed_ms: budget.elapsedMs() },
    stopped_reason: stopped,
    warnings,
    notice: NOTICE,
  });

  // 1. Kandidat alamat: dari 'urls' atau dari pencarian.
  let urls: string[] = [];
  if (input.urls.length > 0) {
    urls = [...new Set(input.urls.map((u) => canonicalizeUrl(u) ?? u))];
  } else {
    const providers = deps.providers ?? resolveProviders(input.provider, deps.env ?? process.env);
    let hits: SearchHit[] | null = null;
    let lastErr: ResearchError | null = null;
    for (const p of providers) {
      if (!budget.canSearch()) break;
      budget.reserveSearch();
      try {
        hits = await p.search(input.query ?? "", {
          maxResults: Math.min(20, input.max_pages * 3),
          includeDomains: input.include_domains,
          excludeDomains: input.exclude_domains,
          language: input.language,
          signal,
        });
        break;
      } catch (e) {
        lastErr = e instanceof ResearchError ? e : new ResearchError("PROVIDER_ERROR", e instanceof Error ? e.message : String(e));
        warnings.push({ code: lastErr.code, message: `${p.name}: ${lastErr.message}` });
      }
    }
    if (hits === null) {
      if (lastErr) throw lastErr;
      stopped = budget.expired() ? "timeout" : "budget_searches";
      return finish([], 0);
    }
    const seen = new Set<string>();
    for (const h of hits) {
      const c = canonicalizeUrl(h.url);
      if (!c || seen.has(c) || !passesDomainFilter(c, input.include_domains, input.exclude_domains)) continue;
      seen.add(c);
      urls.push(c);
    }
    if (urls.length === 0) {
      stopped = "no_results";
      warnings.push({ code: "NO_RESULTS", message: "Pencarian tidak menghasilkan alamat yang bisa dibaca." });
      return finish([], 0);
    }
    urls = urls.slice(0, input.max_pages);
  }

  // 2. Ambil, bersihkan, potong.
  const ownFetcher = deps.fetcher ? null : new SafeFetcher();
  const fetcher: PageFetcher = deps.fetcher ?? (ownFetcher as SafeFetcher);
  const robots = deps.ignoreRobots ? null : new RobotsChecker(fetcher);
  const globalLimit = pLimit(5);
  const hostLimits = new Map<string, LimitFunction>();
  const hostLimit = (u: string): LimitFunction => {
    let host = "";
    try { host = new URL(u).hostname; } catch { /* host kosong */ }
    let l = hostLimits.get(host);
    if (!l) { l = pLimit(2); hostLimits.set(host, l); }
    return l;
  };

  const processPage = async (url: string, i: number): Promise<Processed> => {
    const base: PageResult = {
      source_index: i + 1, url, final_url: null, title: null, published: null, retrieved_at: retrievedAt,
      language: null, content_hash: null, changed: null, status: "ok", chunks: [],
    };
    const fail = (status: PageResult["status"], code?: ResearchError["code"], skippedForTime = false): Processed => ({
      result: { ...base, status, ...(code ? { error_code: code } : {}) }, chunks: [], skippedForTime,
    });
    if (budget.expired()) return fail("skipped_budget", "BUDGET_EXHAUSTED", true);
    if (!budget.reservePage()) return fail("skipped_budget", "BUDGET_EXHAUSTED");
    try {
      if (robots && !(await robots.isAllowed(url, signal))) return fail("robots_disallowed");
      const page = await fetcher.fetchPage(url, signal);
      const ex = extractPage(page.body);
      if (!ex) return { result: { ...base, final_url: page.finalUrl, status: "empty", error_code: "EXTRACTION_EMPTY" }, chunks: [], skippedForTime: false };
      return {
        result: { ...base, final_url: page.finalUrl, title: ex.title, published: ex.published, language: ex.language, content_hash: ex.contentHash },
        chunks: splitIntoChunks(ex.markdown),
        skippedForTime: false,
      };
    } catch (e) {
      const err = e instanceof ResearchError ? e : new ResearchError("FETCH_FAILED", e instanceof Error ? e.message : String(e));
      if (err.code === "BLOCKED_URL") return fail("blocked", err.code);
      return fail("failed", err.code);
    }
  };

  let processed: Processed[];
  try {
    processed = await Promise.all(urls.map((u, i) => globalLimit(() => hostLimit(u)(() => processPage(u, i)))));
  } finally {
    await ownFetcher?.close();
  }
  if (processed.some((p) => p.skippedForTime) || (budget.expired() && processed.some((p) => p.result.error_code === "TIMEOUT"))) {
    stopped = "timeout";
  }

  // 3. Susun: nilai, pilih sesuai anggaran token, urutkan.
  const cands: Candidate[] = [];
  const all: { pageIdx: number; chunk: RawChunk }[] = [];
  processed.forEach((p, pageIdx) => p.chunks.forEach((chunk) => all.push({ pageIdx, chunk })));
  const scores = input.query !== undefined ? bm25(all.map((a) => a.chunk), input.query, input.language) : null;
  all.forEach((a, k) => cands.push({ ...a, score: scores ? (scores[k] ?? 0) : null }));
  const chosen = selectChunks(cands, input.max_tokens_out);

  let tokensOut = 0;
  const results = processed.map((p, pageIdx) => {
    const mine = chosen.filter((c) => c.pageIdx === pageIdx);
    const r = p.result;
    if (r.status === "ok" && mine.length === 0) {
      r.status = "skipped_budget";
      r.error_code = "BUDGET_EXHAUSTED";
      if (stopped === "completed") stopped = "budget_tokens";
      return r;
    }
    tokensOut += mine.reduce((s, c) => s + c.chunk.tokens, 0);
    if (input.output === "markdown") r.markdown = mine.map((c) => c.chunk.text).join("\n\n");
    else r.chunks = mine.map((c) => ({ text: c.chunk.text, heading_path: c.chunk.headingPath, score: c.score, tokens: c.chunk.tokens }));
    return r;
  });

  if (input.previous_hash !== undefined) {
    if (results.length === 1 && results[0]?.content_hash) results[0].changed = results[0].content_hash !== input.previous_hash;
    else warnings.push({ code: "PREVIOUS_HASH_IGNORED", message: "previous_hash hanya dipakai bila tepat satu halaman berhasil dibaca." });
  }
  return finish(results, tokensOut);
}
