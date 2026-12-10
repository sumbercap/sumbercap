import { ResearchError } from "../errors.js";
import { SearxngProvider } from "./searxng.js";
import { TavilyProvider } from "./tavily.js";
import type { SearchProvider } from "./types.js";

export interface ProviderEnv {
  TAVILY_API_KEY?: string | undefined;
  SEARXNG_BASE_URL?: string | undefined;
  SEARCH_PROVIDER_ORDER?: string | undefined;
}

type Name = "tavily" | "searxng";

function build(name: Name, env: ProviderEnv): SearchProvider | null {
  if (name === "tavily") return env.TAVILY_API_KEY ? new TavilyProvider(env.TAVILY_API_KEY) : null;
  return env.SEARXNG_BASE_URL ? new SearxngProvider(env.SEARXNG_BASE_URL) : null;
}

/** Daftar penyedia sesuai permintaan. Urutan bawaan `auto`: Tavily (bila ada key), lalu SearXNG. */
export function resolveProviders(requested: "auto" | Name, env: ProviderEnv): SearchProvider[] {
  if (requested !== "auto") {
    const p = build(requested, env);
    if (!p) {
      const need = requested === "tavily" ? "TAVILY_API_KEY" : "SEARXNG_BASE_URL";
      throw new ResearchError("PROVIDER_NOT_CONFIGURED", `Penyedia '${requested}' belum dikonfigurasi. Isi ${need}.`);
    }
    return [p];
  }
  const order = (env.SEARCH_PROVIDER_ORDER ?? "tavily,searxng")
    .split(",").map((s) => s.trim().toLowerCase()).filter((s): s is Name => s === "tavily" || s === "searxng");
  const list = order.map((n) => build(n, env)).filter((p): p is SearchProvider => p !== null);
  if (list.length === 0) {
    throw new ResearchError("PROVIDER_NOT_CONFIGURED", "Tidak ada penyedia pencarian yang dikonfigurasi. Isi TAVILY_API_KEY atau SEARXNG_BASE_URL, atau berikan 'urls' agar pencarian dilewati.");
  }
  return list;
}

export { TavilyProvider, SearxngProvider };
export type { SearchProvider, SearchHit, SearchOptions } from "./types.js";
