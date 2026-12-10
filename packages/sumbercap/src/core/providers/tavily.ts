import { ResearchError } from "../errors.js";
import type { SearchHit, SearchOptions, SearchProvider } from "./types.js";

interface TavilyResponse {
  results?: { url?: string; title?: string; content?: string; published_date?: string }[];
}

export class TavilyProvider implements SearchProvider {
  readonly name = "tavily" as const;
  constructor(
    private readonly apiKey: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async search(query: string, o: SearchOptions): Promise<SearchHit[]> {
    let res: Response;
    try {
      res = await this.fetchImpl("https://api.tavily.com/search", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${this.apiKey}` },
        body: JSON.stringify({
          query,
          search_depth: "basic",
          max_results: Math.max(1, Math.min(20, o.maxResults)),
          include_domains: o.includeDomains,
          exclude_domains: o.excludeDomains,
          include_answer: false,
          include_raw_content: false,
        }),
        signal: o.signal,
      });
    } catch (e) {
      if (o.signal.aborted) throw new ResearchError("TIMEOUT", "Batas waktu habis saat mencari (Tavily).");
      throw new ResearchError("PROVIDER_ERROR", `Tavily tidak dapat dihubungi: ${e instanceof Error ? e.message : String(e)}`);
    }
    if (res.status === 401 || res.status === 403) throw new ResearchError("PROVIDER_AUTH", "Key Tavily ditolak. Periksa TAVILY_API_KEY.");
    if (res.status === 429) throw new ResearchError("PROVIDER_RATE_LIMIT", "Batas pemakaian Tavily tercapai.");
    if (!res.ok) throw new ResearchError("PROVIDER_ERROR", `Tavily menjawab HTTP ${res.status}.`);
    const data = (await res.json()) as TavilyResponse;
    const hits: SearchHit[] = [];
    for (const r of data.results ?? []) {
      if (!r.url) continue;
      hits.push({ url: r.url, title: r.title ?? "", snippet: r.content ?? "", ...(r.published_date ? { publishedAt: r.published_date } : {}) });
    }
    return hits;
  }
}
