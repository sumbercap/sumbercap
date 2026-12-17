import dns from "node:dns";
import type { LookupFunction } from "node:net";
import zlib from "node:zlib";
import { pipeline } from "node:stream/promises";
import type { Transform } from "node:stream";
import { Agent, request, type Dispatcher } from "undici";
import ipaddr from "ipaddr.js";
import { ResearchError } from "./errors.js";
import { REPO_URL, VERSION } from "./version.js";

export const DEFAULT_USER_AGENT = `SumberCap/${VERSION} (+${REPO_URL})`;

export class FetchError extends ResearchError {
  readonly httpStatus: number | undefined;
  constructor(code: ConstructorParameters<typeof ResearchError>[0], message: string, httpStatus?: number) {
    super(code, message);
    this.httpStatus = httpStatus;
  }
}

class BlockedAddressError extends Error {
  readonly sumbercapBlocked = true;
}

/** True hanya untuk alamat IP publik (unicast global). Semua rentang khusus, termasuk IPv4-mapped, ditolak. */
export function isPublicAddress(address: string): boolean {
  const a = address.replace(/^\[|\]$/g, "");
  if (!ipaddr.isValid(a)) return false;
  return ipaddr.parse(a).range() === "unicast";
}

export interface SafeFetcherOptions {
  userAgent?: string;
  /** Hanya untuk uji dan server milik sendiri. Jangan diaktifkan dari masukan pengguna. */
  allowPrivateNetwork?: boolean;
  allowedPorts?: number[];
  maxBytes?: number;
  maxRedirects?: number;
  connectTimeoutMs?: number;
  headersTimeoutMs?: number;
  bodyTimeoutMs?: number;
  totalTimeoutMs?: number;
  /** Hanya untuk uji (mis. MockAgent). Mengganti Agent bawaan; pemeriksaan alamat tetap berlaku. */
  dispatcher?: Dispatcher;
}

export interface FetchedPage {
  finalUrl: string;
  status: number;
  contentType: string;
  body: string;
  truncated: boolean;
  /** Hanya untuk pengukuran: waktu sampai header, waktu membaca isi, pengodean, dan Content-Length. */
  timings?: { headersMs: number; bodyMs: number; encoding: string; contentLength: number | null };
}

/** Menutup isi respons tanpa melempar galat tak tertangkap (undici memancarkan AbortError saat destroy). */
function discard(body: { on(e: "error", l: () => void): unknown; destroy(): unknown }): void {
  body.on("error", () => undefined);
  body.destroy();
}

const REDIRECT = new Set([301, 302, 303, 307, 308]);
const HTML_TYPES = ["text/html", "application/xhtml+xml", "text/plain"];

export class SafeFetcher {
  private readonly o: Required<Omit<SafeFetcherOptions, "dispatcher">>;
  private readonly agent: Dispatcher;

  constructor(opts: SafeFetcherOptions = {}) {
    this.o = {
      userAgent: opts.userAgent ?? DEFAULT_USER_AGENT,
      allowPrivateNetwork: opts.allowPrivateNetwork ?? false,
      allowedPorts: opts.allowedPorts ?? [80, 443],
      maxBytes: opts.maxBytes ?? 2 * 1024 * 1024,
      maxRedirects: opts.maxRedirects ?? 5,
      connectTimeoutMs: opts.connectTimeoutMs ?? 5000,
      headersTimeoutMs: opts.headersTimeoutMs ?? 8000,
      bodyTimeoutMs: opts.bodyTimeoutMs ?? 10000,
      totalTimeoutMs: opts.totalTimeoutMs ?? 15000,
    };
    const allowPrivate = this.o.allowPrivateNetwork;
    const lookup: LookupFunction = (hostname, options, cb) => {
      dns.lookup(hostname, { ...options, all: true, verbatim: true }, (err, addrs) => {
        if (err) { cb(err, "", 0); return; }
        if (!allowPrivate && addrs.some((x) => !isPublicAddress(x.address))) {
          cb(new BlockedAddressError(`Alamat terlarang untuk ${hostname}`), "", 0);
          return;
        }
        const first = addrs[0];
        if (!first) { cb(new Error("DNS tidak mengembalikan alamat"), "", 0); return; }
        if (options.all) cb(null, addrs);
        else cb(null, first.address, first.family);
      });
    };
    this.agent = opts.dispatcher ?? new Agent({ connect: { timeout: this.o.connectTimeoutMs, lookup } });
  }

  async close(): Promise<void> { await this.agent.close(); }

  /** Memeriksa skema, kredensial, port, dan IP literal. Pemeriksaan hasil DNS dilakukan di kait lookup. */
  validateUrl(raw: string): URL {
    let u: URL;
    try { u = new URL(raw); } catch { throw new FetchError("BLOCKED_URL", `Alamat tidak valid: ${raw}`); }
    if (u.protocol !== "http:" && u.protocol !== "https:") throw new FetchError("BLOCKED_URL", `Skema tidak diizinkan: ${u.protocol}`);
    if (u.username || u.password) throw new FetchError("BLOCKED_URL", "Alamat dengan nama pengguna atau kata sandi ditolak.");
    const port = u.port ? Number(u.port) : u.protocol === "https:" ? 443 : 80;
    if (!this.o.allowedPorts.includes(port)) throw new FetchError("BLOCKED_URL", `Port tidak diizinkan: ${port}`);
    const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
    if (!this.o.allowPrivateNetwork) {
      if (host === "localhost" || host.endsWith(".localhost")) throw new FetchError("BLOCKED_URL", "Host lokal ditolak.");
      if (ipaddr.isValid(host) && !isPublicAddress(host)) throw new FetchError("BLOCKED_URL", `Alamat IP terlarang: ${host}`);
    }
    return u;
  }

  /** Satu permintaan dengan pengalihan manual. Tidak melempar galat untuk status 4xx dan 5xx. */
  async rawGet(url: string, opts: { maxBytes?: number; signal?: AbortSignal; requireHtml?: boolean } = {}): Promise<FetchedPage> {
    const timeout = AbortSignal.timeout(this.o.totalTimeoutMs);
    const signal = opts.signal ? AbortSignal.any([timeout, opts.signal]) : timeout;
    const maxBytes = opts.maxBytes ?? this.o.maxBytes;
    let current = this.validateUrl(url);
    try {
      for (let hop = 0; hop <= this.o.maxRedirects; hop++) {
        const tReq = performance.now();
        const res = await request(current, {
          method: "GET",
          dispatcher: this.agent,
          signal,
          headersTimeout: this.o.headersTimeoutMs,
          bodyTimeout: this.o.bodyTimeoutMs,
          headers: {
            "user-agent": this.o.userAgent,
            accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.1",
            "accept-encoding": "gzip, deflate, br",
          },
        });
        if (REDIRECT.has(res.statusCode)) {
          const loc = res.headers["location"];
          discard(res.body);
          if (typeof loc !== "string" || !loc) throw new FetchError("FETCH_FAILED", "Pengalihan tanpa tujuan.", res.statusCode);
          current = this.validateUrl(new URL(loc, current).toString());
          continue;
        }
        const headersMs = Math.round(performance.now() - tReq);
        const contentType = String(res.headers["content-type"] ?? "").toLowerCase();
        const mime = contentType.split(";")[0]?.trim() ?? "";
        if (res.statusCode >= 400) {
          discard(res.body);
          return { finalUrl: current.toString(), status: res.statusCode, contentType, body: "", truncated: false };
        }
        if (opts.requireHtml && !HTML_TYPES.includes(mime)) {
          discard(res.body);
          throw new FetchError("UNSUPPORTED_CONTENT", `Jenis isi tidak didukung: ${mime || "(kosong)"}`, res.statusCode);
        }
        const tBody = performance.now();
        const { buffer, truncated } = await this.readBody(res.body, String(res.headers["content-encoding"] ?? ""), maxBytes);
        const bodyMs = Math.round(performance.now() - tBody);
        const cl = Number(res.headers["content-length"]);
        return {
          finalUrl: current.toString(), status: res.statusCode, contentType, body: decodeBody(buffer, contentType), truncated,
          timings: { headersMs, bodyMs, encoding: String(res.headers["content-encoding"] ?? ""), contentLength: Number.isFinite(cl) ? cl : null },
        };
      }
      throw new FetchError("FETCH_FAILED", "Terlalu banyak pengalihan.");
    } catch (e) {
      throw mapError(e);
    }
  }

  /** Mengambil halaman untuk dibaca. Satu percobaan ulang untuk 5xx dan timeout. */
  async fetchPage(url: string, signal?: AbortSignal): Promise<FetchedPage> {
    for (let attempt = 0; ; attempt++) {
      try {
        const page = await this.rawGet(url, { requireHtml: true, ...(signal ? { signal } : {}) });
        if (page.status >= 500 && attempt === 0) throw new FetchError("FETCH_FAILED", `HTTP ${page.status}`, page.status);
        if (page.status >= 400) throw new FetchError("FETCH_FAILED", `HTTP ${page.status}`, page.status);
        return page;
      } catch (e) {
        const err = e instanceof ResearchError ? e : mapError(e);
        const retryable = err.code === "TIMEOUT" || (err instanceof FetchError && (err.httpStatus ?? 0) >= 500);
        if (attempt === 0 && retryable && !signal?.aborted) {
          await new Promise((r) => setTimeout(r, 200 + Math.random() * 400));
          continue;
        }
        throw err;
      }
    }
  }

  private async readBody(
    body: NodeJS.ReadableStream,
    encodingHeader: string,
    maxBytes: number,
  ): Promise<{ buffer: Buffer; truncated: boolean }> {
    const enc = encodingHeader.toLowerCase().trim();
    let decoder: Transform | null = null;
    if (enc === "gzip" || enc === "x-gzip") decoder = zlib.createGunzip();
    else if (enc === "deflate") decoder = zlib.createInflate();
    else if (enc === "br") decoder = zlib.createBrotliDecompress();
    else if (enc !== "" && enc !== "identity") throw new FetchError("UNSUPPORTED_CONTENT", `Pengodean isi tidak didukung: ${enc}`);

    const chunks: Buffer[] = [];
    let total = 0;
    let truncated = false;
    const sink = async (source: AsyncIterable<string | Buffer>): Promise<void> => {
      for await (const c of source) {
        const b = Buffer.from(c);
        if (total + b.length > maxBytes) {
          chunks.push(b.subarray(0, maxBytes - total));
          total = maxBytes;
          truncated = true;
          break;
        }
        chunks.push(b);
        total += b.length;
      }
    };
    try {
      if (decoder) await pipeline(body, decoder, sink);
      else await pipeline(body, sink);
    } catch (e) {
      // Memotong di batas ukuran menutup aliran lebih awal dan menimbulkan AbortError yang disengaja.
      if (!truncated) throw e;
    }
    return { buffer: Buffer.concat(chunks), truncated };
  }
}

function decodeBody(buf: Buffer, contentType: string): string {
  let label = /charset=([^;\s]+)/i.exec(contentType)?.[1];
  if (!label) {
    const head = buf.subarray(0, 2048).toString("latin1");
    label = /<meta[^>]+charset=["']?([\w-]+)/i.exec(head)?.[1];
  }
  try {
    return new TextDecoder(label ?? "utf-8").decode(buf);
  } catch {
    return new TextDecoder("utf-8").decode(buf);
  }
}

function causeChain(e: unknown): unknown[] {
  const out: unknown[] = [];
  let cur: unknown = e;
  for (let i = 0; cur && i < 6; i++) {
    out.push(cur);
    cur = (cur as { cause?: unknown }).cause;
  }
  return out;
}

export function mapError(e: unknown): ResearchError {
  if (e instanceof ResearchError) return e;
  for (const x of causeChain(e)) {
    if (x instanceof BlockedAddressError) return new FetchError("BLOCKED_URL", x.message);
  }
  for (const x of causeChain(e)) {
    const c = (x as { code?: string }).code;
    const n = (x as { name?: string }).name;
    if (c === "UND_ERR_CONNECT_TIMEOUT" || c === "UND_ERR_HEADERS_TIMEOUT" || c === "UND_ERR_BODY_TIMEOUT" || n === "TimeoutError" || n === "AbortError") {
      return new FetchError("TIMEOUT", "Batas waktu terlampaui.");
    }
  }
  const msg = e instanceof Error ? e.message : String(e);
  return new FetchError("FETCH_FAILED", msg);
}
