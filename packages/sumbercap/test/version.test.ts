import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_USER_AGENT } from "../src/core/safe-fetch.js";
import { REPO_URL, VERSION } from "../src/core/version.js";

const pj = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
  version: string; repository: { url: string; directory?: string }; publishConfig?: { provenance?: boolean; access?: string };
};

describe("konsistensi rilis", () => {
  it("VERSION di kode sama dengan versi di package.json", () => {
    expect(VERSION).toBe(pj.version);
  });
  it("User-Agent memuat versi dan alamat repositori yang sama dengan package.json", () => {
    expect(DEFAULT_USER_AGENT).toBe(`SumberCap/${pj.version} (+${REPO_URL})`);
    expect(pj.repository.url).toBe(`git+${REPO_URL}.git`);
  });
  it("tidak ada alamat repositori lama di User-Agent", () => {
    expect(DEFAULT_USER_AGENT).not.toMatch(/Steven-Tampubolon/i);
  });
  it("publikasi manual tidak dikunci ke provenance (diaktifkan lewat trusted publishing di G8)", () => {
    expect(pj.publishConfig?.provenance).toBeUndefined();
    expect(pj.publishConfig?.access).toBe("public");
  });
});
