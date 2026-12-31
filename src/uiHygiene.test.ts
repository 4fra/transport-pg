import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadCatalog } from "./lib/catalog.js";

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

  it("keeps podstawy-logistyki 90s cheat sheets verbal-only with zero LaTeX formulas", () => {
    const catalog = loadCatalog();
    const log = catalog.semesters
      .flatMap((s) => s.subjects)
      .find((subj) => subj.slug === "podstawy-logistyki");
    expect(log).toBeDefined();
    expect(log!.modules.length).toBe(4);
    for (const mod of log!.modules) {
      expect(mod.cheatSheet?.mode).toBe("theory");
      const text = [
        ...(mod.cheatSheet?.coreFormulas ?? []),
        ...(mod.cheatSheet?.algorithmSteps ?? []),
        ...(mod.cheatSheet?.pitfalls ?? []),
      ].join("\n");
      expect(text, `${mod.slug} must not contain LaTeX`).not.toMatch(/\$|\\frac|\\sqrt|\\sum|\\text/);
    }
  });

  it("enforces Zero-Sus hygiene (no lecturer names, slide codes, or exam leak labels)", () => {
    const violations: string[] = [];
    const rules: [string, RegExp][] = [
      ["slide-code", /\bPL#\d|\bGW_[A-Z0-9]+|\bCW\d{2}|\bKIT\d|\bZ[1-3]_[A-Z]/],
      ["lecturer-name", /\b(dr|dra|prof|hab|mgr|doc)\.?\s+[A-ZĄĆĘŁŃÓŚŹŻ][a-ząćęłńóśźż]+/],
      ["leak-label", /wejściówk[a-ząćęłńóśźż]*|na\s+wykładzie\s+\d|z\s+wykładu\s+\d|według\s+slajdu|na\s+slajdach|prezentacj[a-ząćęłńóśźż]*\s+PL/i],
    ];
    for (const rel of [...walk("content", CONTENT_EXTS), ...walk("public/reports", new Set([".html"]))]) {
      if (rel === "content/lock.json") continue;
      const txt = fs.readFileSync(path.join(ROOT, rel), "utf8");
      for (const [label, re] of rules) {
        const m = txt.match(re);
        if (m) violations.push(`${rel} [${label}]: ${m[0]}`);
      }
    }
    const seedPath = path.join(ROOT, "public/radar-seed.json");
    if (fs.existsSync(seedPath)) {
      const seedTxt = fs.readFileSync(seedPath, "utf8");
      const lecRule = rules.find(([label]) => label === "lecturer-name")![1];
      const m = seedTxt.match(lecRule);
      if (m) violations.push(`public/radar-seed.json [lecturer-name]: ${m[0]}`);
    }
    expect(violations).toEqual([]);
  });
});
