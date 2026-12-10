#!/usr/bin/env node
import { Command, InvalidArgumentError } from "commander";
import { research } from "../core/research.js";
import { ResearchError } from "../core/errors.js";
import type { ResearchOutput } from "../core/types.js";
import { VERSION } from "../core/version.js";
import { runStdio } from "../mcp/stdio.js";

function int(v: string): number {
  const n = Number(v);
  if (!Number.isInteger(n)) throw new InvalidArgumentError("Harus bilangan bulat.");
  return n;
}

function localDeps(): { ignoreRobots?: boolean } {
  return process.env["SUMBERCAP_IGNORE_ROBOTS"] === "1" ? { ignoreRobots: true } : {};
}

function render(out: ResearchOutput): string {
  const lines: string[] = [];
  for (const r of out.results) {
    lines.push(`[${r.source_index}] ${r.title ?? "(tanpa judul)"}  (${r.status})`, `    ${r.final_url ?? r.url}`);
    if (r.error_code) lines.push(`    galat: ${r.error_code}`);
    if (r.markdown) lines.push("", r.markdown);
    for (const c of r.chunks) lines.push("", `    > ${c.heading_path.join(" / ") || "(awal halaman)"}`, c.text);
    lines.push("");
  }
  for (const w of out.warnings) lines.push(`peringatan [${w.code}]: ${w.message}`);
  lines.push(`berhenti: ${out.stopped_reason} | pencarian ${out.usage.searches}, halaman ${out.usage.pages}, token ${out.usage.tokens_out}, ${out.usage.elapsed_ms} ms`);
  lines.push(out.notice);
  return lines.join("\n");
}

async function run(input: Record<string, unknown>, json: boolean): Promise<void> {
  try {
    const out = await research(input, localDeps());
    process.stdout.write(json ? `${JSON.stringify(out, null, 2)}\n` : `${render(out)}\n`);
  } catch (e) {
    const err = e instanceof ResearchError ? e : new ResearchError("FETCH_FAILED", e instanceof Error ? e.message : String(e));
    process.stderr.write(`Galat [${err.code}]: ${err.message}\n`);
    process.exitCode = 1;
  }
}

const program = new Command().name("sumbercap").description("Riset web untuk AI agent: cari, baca, bersihkan, susun, dengan sumber.").version(VERSION);

const common = (c: Command): Command =>
  c.option("--max-pages <n>", "batas halaman (1-5)", int)
    .option("--max-tokens <n>", "batas token keluaran", int)
    .option("--timeout <ms>", "batas waktu total (ms)", int)
    .option("--provider <nama>", "auto | tavily | searxng")
    .option("--language <kode>", "auto | id | en")
    .option("--include <domain...>", "hanya domain ini")
    .option("--exclude <domain...>", "buang domain ini")
    .option("--markdown", "keluaran markdown, bukan potongan")
    .option("--previous-hash <hash>", "content_hash sebelumnya")
    .option("--json", "keluaran JSON terstruktur");

function toInput(o: Record<string, unknown>, extra: Record<string, unknown>): Record<string, unknown> {
  const m: Record<string, unknown> = { ...extra };
  const map: [string, string][] = [["maxPages", "max_pages"], ["maxTokens", "max_tokens_out"], ["timeout", "timeout_ms"], ["provider", "provider"], ["language", "language"], ["include", "include_domains"], ["exclude", "exclude_domains"], ["previousHash", "previous_hash"]];
  for (const [from, to] of map) if (o[from] !== undefined) m[to] = o[from];
  if (o["markdown"]) m["output"] = "markdown";
  return m;
}

common(program.command("research").description("Cari lalu baca halaman untuk satu pertanyaan").argument("<pertanyaan...>"))
  .action(async (q: string[], o: Record<string, unknown>) => run(toInput(o, { query: q.join(" ") }), Boolean(o["json"])));

common(program.command("read").description("Baca halaman tertentu tanpa mencari").argument("<url...>").option("--query <teks>", "menilai relevansi potongan"))
  .action(async (urls: string[], o: Record<string, unknown>) => run(toInput(o, { urls, ...(o["query"] ? { query: o["query"] } : {}) }), Boolean(o["json"])));

program.command("serve").description("Jalankan server MCP")
  .option("--stdio", "lewat stdio (bawaan)")
  .option("--http", "lewat HTTP lokal (belum tersedia di versi ini)")
  .action((o: { http?: boolean }) => {
    if (o.http) { process.stderr.write("Mode --http belum tersedia di versi ini. Pakai --stdio.\n"); process.exitCode = 2; return; }
    process.stderr.write("SumberCap MCP (stdio) berjalan.\n");
    runStdio(localDeps());
  });

await program.parseAsync(process.argv);
