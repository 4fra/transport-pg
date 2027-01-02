import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadCatalog, loadProblemSet } from "./lib/catalog.js";
import { hasPhysicsDiagram, renderPhysicsDiagram } from "./lib/physics/diagrams.js";

const EXPECTED_SLUGS = [
  "kinematyka",
  "dynamika",
  "zasady-zachowania",
  "bryla-sztywna",
  "ruch-drgajacy",
  "fale-mechaniczne",
];

const NUMERIC_GIVEN_RE =
  /=\s*\d+(?:[.,{]\d+[}]?)?\s*(?:\\text\{|\\,\s*)?(?:m\/s\^2|m\/s|kg\/m|kg\/s|N\/m|W\/m\^2|rad\/s|cm|mm|km|Hz|dB|kg|m|s|N|W|J)(?![a-zA-Z])/;

describe("Fizyka I symbolic kolokwium quality gates", () => {
  it("defines exactly 6 ordered physics modules matching the kolokwium structure", () => {
    const catalog = loadCatalog();
    const fiz = catalog.semesters
      .flatMap((s) => s.subjects)
      .find((subj) => subj.slug === "fizyka");
    expect(fiz).toBeDefined();
    expect(fiz!.modules.map((m) => m.slug)).toEqual(EXPECTED_SLUGS);
    expect(fiz!.modules.map((m) => m.order)).toEqual([1, 2, 3, 4, 5, 6]);
    for (const mod of fiz!.modules) {
      expect(mod.problemSetPath).toBeTruthy();
      expect(fs.existsSync(path.join(process.cwd(), mod.problemSetPath!))).toBe(true);
    }
  });

  it("enforces 60 pure-symbolic problems (3/4/3 per module) with symbols, sanity checks, SymPy, and valid FBD IDs", () => {
    const catalog = loadCatalog();
    const fiz = catalog.semesters
      .flatMap((s) => s.subjects)
      .find((subj) => subj.slug === "fizyka")!;

    let total = 0;
    const issues: string[] = [];

    for (const mod of fiz.modules) {
      const ps = loadProblemSet(mod.problemSetPath);
      if (!ps) {
        issues.push(`${mod.slug}: missing problem set`);
        continue;
      }
      if (ps.problems.length !== 10) {
        issues.push(`${mod.slug}: expected 10 problems, got ${ps.problems.length}`);
      }
      const counts = { 1: 0, 2: 0, 3: 0 };
      for (const p of ps.problems) {
        total += 1;
        counts[p.difficulty] += 1;
        if (!p.givenSymbols.length) issues.push(`${mod.slug}/${p.id}: empty givenSymbols`);
        if (!p.sanityCheckMd) issues.push(`${mod.slug}/${p.id}: missing sanityCheckMd`);
        if (!p.verificationPy) issues.push(`${mod.slug}/${p.id}: missing verificationPy`);
        if (NUMERIC_GIVEN_RE.test(p.statementMd)) {
          issues.push(`${mod.slug}/${p.id}: numeric given detected in statementMd`);
        }
        if (p.difficulty === 3) {
          if (!p.statementMd.includes("**a)**") || !p.statementMd.includes("**b)**") || !p.statementMd.includes("**c)**")) {
            issues.push(`${mod.slug}/${p.id}: level 3 problem must contain a), b), c) sub-parts`);
          }
          if (!p.strategyPrompt) {
            issues.push(`${mod.slug}/${p.id}: level 3 problem missing strategyPrompt`);
          }
        }
        if (p.diagramId) {
          if (!hasPhysicsDiagram(p.diagramId)) {
            issues.push(`${mod.slug}/${p.id}: unknown diagramId "${p.diagramId}"`);
          } else if (!renderPhysicsDiagram(p.diagramId).startsWith("<svg ")) {
            issues.push(`${mod.slug}/${p.id}: diagramId "${p.diagramId}" failed to render SVG`);
          }
        }
      }
      if (counts[1] !== 3 || counts[2] !== 4 || counts[3] !== 3) {
        issues.push(`${mod.slug}: expected difficulty split 3/4/3, got ${counts[1]}/${counts[2]}/${counts[3]}`);
      }
    }

    expect(total).toBe(60);
    expect(issues).toEqual([]);
  });
});
