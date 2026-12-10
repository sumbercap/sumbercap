import { z } from "zod";

/** Bentuk dasar masukan tool `research` (kontrak G1). Dipakai juga sebagai skema tool MCP. */
export const InputShape = z.object({
  query: z.string().min(1).max(500).optional().describe("Pertanyaan atau kata kunci pencarian. Wajib bila 'urls' kosong."),
  urls: z.array(z.string().max(2048)).max(5).default([]).describe("Alamat halaman yang dibaca langsung (maksimal 5). Bila diisi, pencarian dilewati."),
  max_pages: z.number().int().min(1).max(5).optional().describe("Batas halaman yang dibaca (1 sampai 5). Bawaan: 3, atau jumlah 'urls' bila diisi."),
  max_searches: z.number().int().min(1).max(2).default(1).describe("Batas pencarian (1 atau 2). Angka 2 memungkinkan pindah penyedia saat gagal."),
  max_tokens_out: z.number().int().min(200).max(20000).default(3000).describe("Perkiraan batas token keluaran."),
  timeout_ms: z.number().int().min(3000).max(45000).default(20000).describe("Batas waktu total satu panggilan (milidetik)."),
  provider: z.enum(["auto", "tavily", "searxng"]).default("auto").describe("Penyedia pencarian."),
  language: z.enum(["auto", "id", "en"]).default("auto").describe("Bahasa untuk penilaian relevansi."),
  include_domains: z.array(z.string().min(1).max(253)).max(20).default([]).describe("Hanya hasil dari domain ini."),
  exclude_domains: z.array(z.string().min(1).max(253)).max(20).default([]).describe("Buang hasil dari domain ini."),
  output: z.enum(["chunks", "markdown"]).default("chunks").describe("Bentuk keluaran."),
  previous_hash: z.string().regex(/^sha256:[0-9a-f]{64}$/).optional().describe("content_hash dari panggilan sebelumnya, untuk mengisi 'changed'."),
});

export const InputSchema = InputShape.superRefine((v, ctx) => {
  if (v.query === undefined && v.urls.length === 0) {
    ctx.addIssue({ code: "custom", path: ["query"], message: "Isi 'query' atau 'urls'." });
  }
  for (const [i, u] of v.urls.entries()) {
    try {
      new URL(u);
    } catch {
      ctx.addIssue({ code: "custom", path: ["urls", i], message: `Alamat tidak valid: ${u}` });
    }
  }
  if (v.max_pages !== undefined && v.urls.length > v.max_pages) {
    ctx.addIssue({ code: "custom", path: ["urls"], message: "Jumlah 'urls' tidak boleh melebihi 'max_pages'." });
  }
});

export type ParsedInput = z.output<typeof InputSchema>;

/** Masukan setelah bawaan diterapkan. */
export interface ResolvedInput extends Omit<ParsedInput, "max_pages"> {
  max_pages: number;
}

export function resolveInput(p: ParsedInput): ResolvedInput {
  return { ...p, max_pages: p.max_pages ?? (p.urls.length > 0 ? p.urls.length : 3) };
}
