import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const MAIN = fileURLToPath(new URL("../dist/cli/main.js", import.meta.url));

interface Rpc { id?: number; result?: { tools?: { name: string; inputSchema: { properties: Record<string, unknown> } }[]; isError?: boolean; content?: { text: string }[]; serverInfo?: { name: string } } }

async function session(calls: ({ id: number } & Record<string, unknown>)[]): Promise<Map<number, Rpc>> {
  const p = spawn("node", [MAIN, "serve", "--stdio"], { stdio: ["pipe", "pipe", "pipe"], env: { PATH: process.env["PATH"] ?? "" } });
  let buf = "";
  p.stdout.on("data", (d) => { buf += String(d); });
  const send = (o: object): void => { p.stdin.write(`${JSON.stringify(o)}\n`); };
  const diterima = (): Map<number, Rpc> => {
    const out = new Map<number, Rpc>();
    for (const l of buf.split("\n")) {
      if (!l.trim()) continue;
      try { const j = JSON.parse(l) as Rpc; if (j.id !== undefined) out.set(j.id, j); } catch { /* baris belum lengkap */ }
    }
    return out;
  };
  const tunggu = async (ids: number[]): Promise<void> => {
    const batas = Date.now() + 8000;
    while (Date.now() < batas && !ids.every((id) => diterima().has(id))) await new Promise((r) => setTimeout(r, 25));
  };
  send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "uji", version: "0" } } });
  await tunggu([1]);
  send({ jsonrpc: "2.0", method: "notifications/initialized" });
  for (const c of calls) send(c);
  await tunggu(calls.map((c) => c.id));
  p.kill();
  return diterima();
}

describe("server MCP lewat stdio (butuh `npm run build`)", () => {
  it.skipIf(!existsSync(MAIN))("jabat tangan, daftar tool, dan galat tool terstruktur", async () => {
    const r = await session([
      { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
      { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "research", arguments: {} } },
      { jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "research", arguments: { query: "beras" } } },
      { jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "research", arguments: { urls: ["http://127.0.0.1/"] } } },
    ]);
    expect(r.get(1)?.result?.serverInfo?.name).toBe("sumbercap");
    const tool = r.get(2)?.result?.tools?.[0];
    expect(tool?.name).toBe("research");
    expect(Object.keys(tool?.inputSchema.properties ?? {}).sort()).toEqual(["exclude_domains", "include_domains", "language", "max_pages", "max_searches", "max_tokens_out", "output", "previous_hash", "provider", "query", "timeout_ms", "urls"]);
    expect(JSON.parse(r.get(3)?.result?.content?.[0]?.text ?? "{}")).toMatchObject({ code: "INVALID_INPUT" });
    expect(JSON.parse(r.get(4)?.result?.content?.[0]?.text ?? "{}")).toMatchObject({ code: "PROVIDER_NOT_CONFIGURED" });
    // Alamat loopback ditolak oleh SafeFetcher: panggilan sukses, halaman berstatus blocked.
    const blocked = JSON.parse(r.get(5)?.result?.content?.[0]?.text ?? "{}") as { results: { status: string; error_code: string }[] };
    expect(blocked.results[0]).toMatchObject({ status: "blocked", error_code: "BLOCKED_URL" });
  });
});
