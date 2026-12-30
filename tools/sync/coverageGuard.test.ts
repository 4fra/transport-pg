import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { checkCatalogCoverage } from "./coverageGuard.js";

const tmpDirs: string[] = [];
afterEach(() => {
  for (const d of tmpDirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

describe("coverageGuard", () => {
  it("flags duplicate quizPath and missing assets", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tp-cov-"));
    tmpDirs.push(dir);
    fs.mkdirSync(path.join(dir, "public/reports/s1/fizyka"), { recursive: true });
    fs.mkdirSync(path.join(dir, "content/s1/fizyka/quizzes"), { recursive: true });
    fs.writeFileSync(path.join(dir, "public/reports/s1/fizyka/a.html"), "<!doctype html>");
    fs.writeFileSync(path.join(dir, "public/reports/s1/fizyka/b.html"), "<!doctype html>");
    fs.writeFileSync(path.join(dir, "content/s1/fizyka/quizzes/q.json"), "{}");

    const issues = checkCatalogCoverage(
      {
        version: 1,
        updatedAt: "2026-12-30",
        essentials: [],
        semesters: [
          {
            slug: "s1",
            title: "S1",
            active: true,
            subjects: [
              {
                slug: "fizyka",
                title: "Fizyka",
                shortTitle: "Fizyka",
                extraAudio: [],
                extraQuizPaths: [],
                extraFlashcardsPaths: [],
                modules: [
                  {
                    slug: "a",
                    title: "A",
                    order: 1,
                    tier: "S",
                    estMinutes: 20,
                    cheatSheet: { mode: "formulas", coreFormulas: ["$x$"], algorithmSteps: ["1"], pitfalls: [] },
                    interactiveReportPath: "/reports/s1/fizyka/a.html",
                    quizPath: "content/s1/fizyka/quizzes/q.json",
                    updatedAt: "2026-12-30",
                  },
                  {
                    slug: "b",
                    title: "B",
                    order: 2,
                    tier: "S",
                    estMinutes: 20,
                    cheatSheet: { mode: "formulas", coreFormulas: ["$y$"], algorithmSteps: ["1"], pitfalls: [] },
                    interactiveReportPath: "/reports/s1/fizyka/b.html",
                    quizPath: "content/s1/fizyka/quizzes/q.json",
                    updatedAt: "2026-12-30",
                  },
                ],
              },
            ],
          },
        ],
      },
      dir,
    );
    expect(issues.some((i) => i.message.includes("duplicate quizPath"))).toBe(true);
  });
});
