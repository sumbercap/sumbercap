/** Kode galat baku (arsitektur 6.3, ditambah PROVIDER_NOT_CONFIGURED dan PROVIDER_ERROR dari G1/G2). */
export type ErrorCode =
  | "INVALID_INPUT"
  | "BLOCKED_URL"
  | "FETCH_FAILED"
  | "TIMEOUT"
  | "NO_RESULTS"
  | "PROVIDER_AUTH"
  | "PROVIDER_RATE_LIMIT"
  | "PROVIDER_NOT_CONFIGURED"
  | "PROVIDER_ERROR"
  | "BUDGET_EXHAUSTED"
  | "EXTRACTION_EMPTY"
  | "UNSUPPORTED_CONTENT";

/** Galat fatal: menggagalkan seluruh panggilan. Galat per halaman tidak memakai kelas ini. */
export class ResearchError extends Error {
  readonly code: ErrorCode;
  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = "ResearchError";
    this.code = code;
  }
}
