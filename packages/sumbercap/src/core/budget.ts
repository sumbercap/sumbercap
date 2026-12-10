import { ResearchError } from "./errors.js";

/** Pengatur anggaran (ADR-010): pencarian, halaman, dan waktu. Biaya online dijaga Apify lewat maxTotalChargeUsd. */
export class Budget {
  private readonly startedAt: number;
  private readonly deadlineAt: number;
  searches = 0;
  pages = 0;

  constructor(
    readonly maxSearches: number,
    readonly maxPages: number,
    timeoutMs: number,
    private readonly clock: () => number = () => performance.now(),
  ) {
    this.startedAt = this.clock();
    this.deadlineAt = this.startedAt + timeoutMs;
  }

  elapsedMs(): number { return Math.round(this.clock() - this.startedAt); }
  remainingMs(): number { return Math.max(0, this.deadlineAt - this.clock()); }
  expired(): boolean { return this.remainingMs() <= 0; }
  canSearch(): boolean { return this.searches < this.maxSearches && !this.expired(); }
  canReadPage(): boolean { return this.pages < this.maxPages && !this.expired(); }

  reserveSearch(): void {
    if (!this.canSearch()) throw new ResearchError("BUDGET_EXHAUSTED", "Batas pencarian atau waktu habis.");
    this.searches += 1;
  }
  reservePage(): boolean {
    if (!this.canReadPage()) return false;
    this.pages += 1;
    return true;
  }
}
