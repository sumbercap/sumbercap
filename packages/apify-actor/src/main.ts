import { Actor, log } from "apify";
import { research, ResearchError, type TraceEvent } from "sumbercap";

/** Nama event penagihan. Harga ditetapkan di Console Apify (G5), bukan di kode. */
const EVENT = "research-package";

await Actor.init();
try {
  const raw = (await Actor.getInput<Record<string, unknown>>()) ?? {};
  // Key penyedia hanya dari masukan rahasia pengguna, tidak pernah dari variabel lingkungan milik kita.
  const { tavily_api_key: tavilyKey, _trace: trace, ...input } = raw;
  const events: TraceEvent[] = [];
  const env = typeof tavilyKey === "string" && tavilyKey ? { TAVILY_API_KEY: tavilyKey } : {};

  // Batas biaya per run (maxTotalChargeUsd) dijaga Apify. Bila tidak muat satu paket, jangan bekerja.
  const room = Actor.getChargingManager().calculateMaxEventChargeCountWithinLimit(EVENT);
  if (Number.isFinite(room) && room < 1) {
    throw new ResearchError("BUDGET_EXHAUSTED", "Batas biaya maksimum run (maxTotalChargeUsd) terlalu kecil untuk satu paket riset.");
  }

  const out = await research(input, { env, ...(trace === true ? { trace: (e: TraceEvent) => events.push(e) } : {}) });
  await Actor.pushData(trace === true ? { ...out, trace: events } : out);

  // Tagih hanya setelah hasil tertulis, dan hanya bila ada halaman yang benar-benar terbaca.
  if (out.results.some((r) => r.status === "ok")) {
    const charge = await Actor.charge({ eventName: EVENT });
    if (charge.chargedCount < 1) log.info("Tidak ada event yang ditagih (actor belum bermonetisasi atau batas biaya tercapai).");
  }
  await Actor.setStatusMessage(`Selesai: ${out.stopped_reason}, ${out.usage.pages} halaman, ${out.usage.tokens_out} token.`);
  await Actor.exit();
} catch (e) {
  let err = e instanceof ResearchError ? e : new ResearchError("FETCH_FAILED", e instanceof Error ? e.message : String(e));
  if (err.code === "PROVIDER_NOT_CONFIGURED") {
    err = new ResearchError(err.code, "Mode pencarian butuh 'tavily_api_key' di masukan. Atau isi 'urls' untuk membaca halaman langsung tanpa key.");
  }
  await Actor.pushData({ error: { code: err.code, message: err.message } });
  await Actor.fail(`[${err.code}] ${err.message}`);
}
