import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const DIST = fileURLToPath(new URL("../dist/core/index.js", import.meta.url));
const UKUR = fileURLToPath(new URL("../../../bench/harness/ukur-korpus.mjs", import.meta.url));

const ARTIKEL = `<html lang="id"><body><article><h1>Beras</h1><p>${"Beras berasal dari tanaman padi yang ditanam di sawah dengan irigasi teratur sepanjang tahun. ".repeat(6)}</p><h2>Harga</h2><p>Curah hujan tinggi menghambat panen sehingga pasokan berkurang dan pemerintah menggelar operasi pasar secara berkala di berbagai kota besar.</p></article></body></html>`;

describe("alat ukur korpus (butuh `npm run build`)", () => {
  it.skipIf(!existsSync(DIST))("memisahkan pertanyaan valid, tidak valid, dan halaman belum diambil", () => {
    const dir = mkdtempSync(join(tmpdir(), "korpus-"));
    mkdirSync(join(dir, "snapshot"));
    writeFileSync(join(dir, "snapshot", "id-a.html"), ARTIKEL);
    writeFileSync(join(dir, "snapshot", "manifest.json"), JSON.stringify({ "id-a": { status: "ok" } }));
    writeFileSync(join(dir, "urls.json"), JSON.stringify({ halaman: [{ id: "id-a", url: "https://x.id/a", bahasa: "id" }, { id: "id-b", url: "https://x.id/b", bahasa: "id" }] }));
    writeFileSync(join(dir, "questions.json"), JSON.stringify({ pertanyaan: [
      { id: "ok", bahasa: "id", pertanyaan: "mengapa pasokan beras berkurang?", halaman: ["id-a"], harus_memuat: ["Curah hujan tinggi", "operasi pasar"] },
      { id: "salah", bahasa: "id", pertanyaan: "apa?", halaman: ["id-a"], harus_memuat: ["kalimat yang tidak pernah ada"] },
      { id: "kosong", bahasa: "id", pertanyaan: "apa?", halaman: ["id-b"], harus_memuat: ["x"] },
    ] }));
    const r = spawnSync(process.execPath, [UKUR, "--anggaran=500"], { env: { ...process.env, KORPUS_DIR: `${dir}/`, HASIL_DIR: join(dir, "hasil") }, encoding: "utf8" });
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("valid 1 | tidak_valid 1 | halaman_tidak_tersedia 1 (dari 3)");
    expect(r.stdout).toMatch(/\| 500 \| 1\/1 \| 0\/0 \| 1\/1 \|/);
    expect(r.stdout).toContain("! salah tidak_valid");
    expect(r.stdout).toContain("Token di bagian rujukan");
    expect(r.stdout).toContain("Perbandingan varian");
    expect(r.stdout).toContain("V4 + stemming ringan");
    const d = spawnSync(process.execPath, [UKUR, "--anggaran=500", "--diagnosa=ok"], { env: { ...process.env, KORPUS_DIR: `${dir}/`, HASIL_DIR: join(dir, "hasil") }, encoding: "utf8" });
    expect(d.stdout).toContain("### Diagnosa ok:");
    expect(d.stdout).toMatch(/fakta "Curah hujan tinggi": ada di 1 potongan/);
  });
});
