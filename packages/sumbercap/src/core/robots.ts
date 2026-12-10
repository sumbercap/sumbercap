import robotsParser from "robots-parser";
import { ResearchError } from "./errors.js";
import type { SafeFetcher } from "./safe-fetch.js";

type Rules = { isAllowed(url: string, ua?: string): boolean | undefined } | "allow_all" | "disallow_all";

/** Memeriksa robots.txt per asal (origin), disimpan hanya selama satu run. Mengikuti RFC 9309. */
export class RobotsChecker {
  private readonly cache = new Map<string, Promise<Rules>>();
  constructor(
    private readonly fetcher: Pick<SafeFetcher, "rawGet">,
    private readonly agentToken: string = "SumberCap",
  ) {}

  async isAllowed(url: string, signal?: AbortSignal): Promise<boolean> {
    const u = new URL(url);
    const robotsUrl = `${u.origin}/robots.txt`;
    let p = this.cache.get(u.origin);
    if (!p) {
      p = this.load(robotsUrl, signal);
      this.cache.set(u.origin, p);
    }
    const rules = await p;
    if (rules === "allow_all") return true;
    if (rules === "disallow_all") return false;
    return rules.isAllowed(url, this.agentToken) !== false;
  }

  private async load(robotsUrl: string, signal?: AbortSignal): Promise<Rules> {
    try {
      const res = await this.fetcher.rawGet(robotsUrl, { maxBytes: 500 * 1024, ...(signal ? { signal } : {}) });
      if (res.status >= 200 && res.status < 300) return robotsParser(robotsUrl, res.body);
      if (res.status >= 400 && res.status < 500) return "allow_all"; // tidak ada robots.txt
      return "disallow_all"; // 5xx: dianggap tidak tersedia, RFC 9309 meminta larangan penuh
    } catch (e) {
      // Alamat terlarang harus dilaporkan sebagai BLOCKED_URL, bukan disamarkan sebagai larangan robots.
      if (e instanceof ResearchError && e.code === "BLOCKED_URL") throw e;
      return "disallow_all";
    }
  }
}
