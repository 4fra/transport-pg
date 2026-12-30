import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const SRC_EXTS = new Set([".astro", ".ts", ".js", ".mjs", ".css"]);
const CONTENT_EXTS = new Set([".yaml", ".yml", ".json", ".csv", ".md"]);

function walk(dir: string, exts: Set<string>): string[] {
  const abs = path.join(ROOT, dir);
  if (!fs.existsSync(abs)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
    const rel = path.posix.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walk(rel, exts));
    } else if (exts.has(path.extname(entry.name).toLowerCase()) && !entry.name.endsWith(".test.ts")) {
      out.push(rel);
    }
  }
  return out;
}

describe("UI & Content Anti-Slop Hygiene", () => {
  it("forbids middle dot (U+00B7) and em-dash (U+2014) anywhere in src/", () => {
    const violations: string[] = [];
    for (const rel of walk("src", SRC_EXTS)) {
      const txt = fs.readFileSync(path.join(ROOT, rel), "utf8");
      if (txt.includes("\u00b7")) violations.push(`${rel}: contains middle dot`);
      if (txt.includes("\u2014")) violations.push(`${rel}: contains em-dash`);
    }
    expect(violations).toEqual([]);
  });

  it("forbids em-dash (U+2014) anywhere in content/", () => {
    const violations: string[] = [];
    for (const rel of walk("content", CONTENT_EXTS)) {
      if (rel === "content/lock.json") continue;
      const txt = fs.readFileSync(path.join(ROOT, rel), "utf8");
      if (txt.includes("\u2014")) violations.push(`${rel}: contains em-dash`);
    }
    expect(violations).toEqual([]);
  });
});
