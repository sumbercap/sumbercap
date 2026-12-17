import { ResearchError } from "../errors.js";
import { VERSION } from "../version.js";
import type { SearchHit, SearchOptions, SearchProvider } from "./types.js";

interface SearxResponse {
  results?: { url?: string; title?: string; content?: string; publishedDate?: string | null }[];
}

export class SearxngProvider implements SearchProvider {
  readonly name = "searxng" as const;
  private readonly base: string;
  constructor(
    baseUrl: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {
    if (!/^https?:\/\//i.test(baseUrl)) throw new ResearchError("PROVIDER_NOT_CONFIGURED", "SEARXNG_BASE_URL harus diawali http:// atau https://.");
    this.base = baseUrl.replace(/\/+$/, "");
  }

  async search(query: string, o: SearchOptions): Promise<SearchHit[]> {
    const params = new URLSearchParams({ q: query, format: "json", pageno: "1", language: o.language });
    let res: Response;
    try {
      res = await this.fetchImpl(`${this.base}/search?${params.toString()}`, {
        headers: { accept: "application/json", "user-agent": `SumberCap/${VERSION}` },
        signal: o.signal,
      });
    } catch (e) {
      if (o.signal.aborted) throw new ResearchError("TIMEOUT", "Batas waktu habis saat mencari (SearXNG).");
      throw new ResearchError("PROVIDER_ERROR", `SearXNG tidak dapat dihubungi: ${e instanceof Error ? e.message : String(e)}`);
    }
    if (res.status === 403) {
      throw new ResearchError("PROVIDER_ERROR", "SearXNG menjawab 403. Pastikan format JSON diaktifkan di settings.yml (search.formats memuat json).");
    }
    if (res.status === 429) throw new ResearchError("PROVIDER_RATE_LIMIT", "SearXNG membatasi permintaan.");
    if (!res.ok) throw new ResearchError("PROVIDER_ERROR", `SearXNG menjawab HTTP ${res.status}.`);
    const data = (await res.json()) as SearxResponse;
    const hits: SearchHit[] = [];
    for (const r of data.results ?? []) {
      if (!r.url) continue;
      hits.push({ url: r.url, title: r.title ?? "", snippet: r.content ?? "", ...(r.publishedDate ? { publishedAt: r.publishedDate } : {}) });
    }
    return hits.slice(0, o.maxResults);
  }
}
