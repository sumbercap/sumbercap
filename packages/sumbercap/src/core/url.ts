const TRACKING_PARAM = /^(utm_[a-z0-9_]+|fbclid|gclid|mc_cid|mc_eid|igshid)$/i;

/** URL kanonik: host huruf kecil, tanpa fragmen dan parameter pelacak, parameter terurut. Null bila bukan http(s). */
export function canonicalizeUrl(raw: string): string | null {
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  u.hash = "";
  const keep = [...u.searchParams.entries()].filter(([k]) => !TRACKING_PARAM.test(k));
  keep.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  u.search = "";
  for (const [k, v] of keep) u.searchParams.append(k, v);
  return u.toString();
}

/** Mengubah "https://www.Contoh.id/path" atau "contoh.id" menjadi nama host huruf kecil. */
export function normalizeDomain(input: string): string {
  let d = input.trim().toLowerCase();
  if (d.includes("://")) { try { d = new URL(d).hostname; } catch { /* biarkan */ } }
  d = d.replace(/\/.*$/, "").replace(/^\*\./, "").replace(/^www\./, "").replace(/\.$/, "");
  return d;
}

export function hostMatches(host: string, domain: string): boolean {
  const h = host.toLowerCase().replace(/\.$/, "");
  return h === domain || h.endsWith(`.${domain}`);
}

export function passesDomainFilter(url: string, include: string[], exclude: string[]): boolean {
  let host: string;
  try { host = new URL(url).hostname; } catch { return false; }
  const inc = include.map(normalizeDomain).filter(Boolean);
  const exc = exclude.map(normalizeDomain).filter(Boolean);
  if (exc.some((d) => hostMatches(host, d))) return false;
  if (inc.length > 0 && !inc.some((d) => hostMatches(host, d))) return false;
  return true;
}
