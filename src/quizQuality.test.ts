import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const LOG_QUIZZES = path.join(process.cwd(), "content/s1/podstawy-logistyki/quizzes");
const LOG_REPORTS = path.join(process.cwd(), "public/reports/s1/podstawy-logistyki");

interface QuizFile {
  questions: Array<{
    id: string;
    prompt: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }>;
}

describe("Podstawy logistyki quality gates", () => {
  it("avoids MCQ length bias (correct option should not dominate as longest)", () => {
    let total = 0;
    let longestCorrect = 0;
    for (const file of fs.readdirSync(LOG_QUIZZES).filter((f) => f.endsWith(".json"))) {
      const data = JSON.parse(fs.readFileSync(path.join(LOG_QUIZZES, file), "utf8")) as QuizFile;
      for (const q of data.questions) {
        total += 1;
        const lens = q.options.map((o) => o.length);
        const maxLen = Math.max(...lens);
        if (lens[q.correctIndex] === maxLen && lens.filter((l) => l === maxLen).length === 1) {
          longestCorrect += 1;
        }
      }
    }
    expect(total).toBeGreaterThanOrEqual(75);
    expect(longestCorrect / total).toBeLessThanOrEqual(0.35);
  });

  it("keeps all 5 Logistyka HTML reports free of em-dash, middle dot, and bullet slop", () => {
    const files = fs.readdirSync(LOG_REPORTS).filter((f) => f.endsWith(".html"));
    expect(files.length).toBe(5);
    const bad: string[] = [];
    for (const file of files) {
      const txt = fs.readFileSync(path.join(LOG_REPORTS, file), "utf8");
      if (!txt.includes('data-transport-pg-nav="v1"')) bad.push(`${file}: missing top nav bar`);
      if (txt.includes("\u2014")) bad.push(`${file}: contains em-dash`);
      if (txt.includes("\u00b7")) bad.push(`${file}: contains middle dot`);
      if (txt.includes("\u2022")) bad.push(`${file}: contains bullet`);
    }
    expect(bad).toEqual([]);
  });

  it("keeps podstawy-logistyki free of calculation problem sets and out-of-scope terms", () => {
    const problemsDir = path.join(process.cwd(), "content/s1/podstawy-logistyki/problems");
    expect(fs.existsSync(problemsDir)).toBe(false);

    const catalog = fs.readFileSync(path.join(process.cwd(), "content/catalog.yaml"), "utf8");
    const logBlock = catalog.split("slug: podstawy-logistyki")[1]?.split("slug: podstawy-systemow-transportowych")[0] ?? "";
    expect(logBlock).not.toContain("problemSetPath:");

    const forbidden = [
      /\bTCO\b/,
      /względn[a-ząćęłńóśźż]*\s+koszt[a-ząćęłńóśźż]*\s+reklamacj/i,
      /Perfect Order/i,
      /\bEI_/,
      /\bSR_/,
      /wzór Wilsona|wielkość Wilsona|Model Wilsona|EOQ Wilsona/i,
      /ocen[a-ząćęłńóśźż]*\s+punktow[a-ząćęłńóśźż]*\s+dostawc/i,
      /wykorzystani[a-ząćęłńóśźż]*\s+powierzchni\s+magazyn/i,
    ];
    const violations: string[] = [];
    const scanDir = (dir: string) => {
      if (!fs.existsSync(dir)) return;
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) scanDir(p);
        else if (/\.(json|csv|html)$/.test(e.name)) {
          const txt = fs.readFileSync(p, "utf8");
          for (const re of forbidden) {
            if (re.test(txt)) violations.push(`${path.relative(process.cwd(), p)}: ${re}`);
          }
        }
      }
    };
    scanDir(path.join(process.cwd(), "content/s1/podstawy-logistyki"));
    scanDir(LOG_REPORTS);
    expect(violations).toEqual([]);
  });

  it("keeps podstawy-logistyki quizzes strictly single-choice, deduplicated, and EOQ-free", () => {
    const seenPrompts = new Map<string, string>();
    const issues: string[] = [];
    for (const file of fs.readdirSync(LOG_QUIZZES).filter((f) => f.endsWith(".json"))) {
      const data = JSON.parse(fs.readFileSync(path.join(LOG_QUIZZES, file), "utf8")) as QuizFile;
      for (const q of data.questions) {
        if (/zaznacz wszystkie|wszystkie prawidłowe/i.test(q.prompt)) {
          issues.push(`${file}:${q.id}: multi-select wording in single-choice engine`);
        }
        const norm = q.prompt.toLowerCase().replace(/[^a-ząćęłńóśźż0-9]+/g, " ").trim();
        if (seenPrompts.has(norm)) {
          issues.push(`${file}:${q.id}: duplicate prompt of ${seenPrompts.get(norm)}`);
        } else {
          seenPrompts.set(norm, `${file}:${q.id}`);
        }
        if (/\bEOQ\b/.test(JSON.stringify(q))) {
          issues.push(`${file}:${q.id}: contains EOQ instead of EWZ`);
        }
      }
    }
    expect(issues).toEqual([]);
  });
});
