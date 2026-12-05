import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

function sha256(filePath: string): string {
  const normalized = readFileSync(filePath, "utf8").replace(/\r\n/g, "\n");
  return createHash("sha256").update(normalized).digest("hex");
}

describe("Public brand.css source of truth parity", () => {
  const sourcePath = resolve("landing", "brand.css");
  const derivedPaths = [
    resolve("client", "public", "brand.css"),
    resolve("public", "brand.css"),
    resolve("landing", "public", "brand.css"),
  ];

  test("landing/brand.css exists and scopes .cn-card under .cn-public", () => {
    expect(existsSync(sourcePath)).toBe(true);
    const content = readFileSync(sourcePath, "utf8");
    expect(/^\.cn-card\s*\{/m.test(content)).toBe(false);
    expect(/\.cn-public\s+\.cn-card\s*\{/m.test(content)).toBe(true);
  });

  test.each(derivedPaths)("derived copy matches landing/brand.css SHA-256: %s", (derivedPath) => {
    expect(existsSync(derivedPath)).toBe(true);
    expect(sha256(derivedPath)).toBe(sha256(sourcePath));
  });
});
