import { serveStdio } from "@modelcontextprotocol/server/stdio";
import type { ResearchDeps } from "../core/research.js";
import { createSumberCapServer } from "./server.js";

/** Menjalankan server MCP lewat stdio. stdout dipakai protokol, jadi log hanya ke stderr. */
export function runStdio(deps: ResearchDeps = {}): { close(): Promise<void> } {
  return serveStdio(() => createSumberCapServer(deps));
}
