export interface SearchHit {
  url: string;
  title: string;
  snippet: string;
  publishedAt?: string;
}

export interface SearchOptions {
  maxResults: number;
  includeDomains: string[];
  excludeDomains: string[];
  language: "auto" | "id" | "en";
  signal: AbortSignal;
}

export interface SearchProvider {
  readonly name: "tavily" | "searxng";
  search(query: string, o: SearchOptions): Promise<SearchHit[]>;
}
