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
});
