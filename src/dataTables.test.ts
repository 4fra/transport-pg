import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const S1_DIR = path.join(ROOT, "content/s1");

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQ = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQ = !inQ;
      }
    } else if (ch === "," && !inQ) {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

describe("compact formula sheets (wzory.csv)", () => {
  const subjects = fs.readdirSync(S1_DIR).filter((d) =>
    fs.existsSync(path.join(S1_DIR, d, "meta/wzory.csv")),
  );

  it("uses 4-column compact layout with balanced KaTeX delimiters across all 8 subjects", () => {
    expect(subjects.length).toBe(8);
    const errors: string[] = [];

    for (const subj of subjects) {
      const file = path.join(S1_DIR, subj, "meta/wzory.csv");
      const lines = fs
        .readFileSync(file, "utf8")
        .split(/\r?\n/)
        .filter((l) => l.trim().length > 0);
      if (lines.length < 2) {
        errors.push(`${subj}: fewer than 2 lines`);
        continue;
      }
      lines.forEach((line, idx) => {
        const cols = parseCsvLine(line);
        if (cols.length !== 4) {
          errors.push(`${subj}:${idx + 1} expected 4 columns, got ${cols.length}`);
        }
        cols.forEach((cell, ci) => {
          const dollars = (cell.match(/(?<!\\)\$/g) ?? []).length;
          if (dollars % 2 !== 0) {
            errors.push(`${subj}:${idx + 1} col ${ci + 1} unbalanced $: ${cell}`);
          }
        });
      });
    }
    expect(errors).toEqual([]);
  });

  it("keeps matematyka formulas inside KaTeX without raw ASCII operators", () => {
    const file = path.join(S1_DIR, "matematyka/meta/wzory.csv");
    const lines = fs
      .readFileSync(file, "utf8")
      .split(/\r?\n/)
      .filter((l) => l.trim().length > 0)
      .slice(1);
    const rawMiddleDots = lines.filter((l) => l.includes("·"));
    expect(rawMiddleDots).toEqual([]);
    const withMath = lines.filter((l) => parseCsvLine(l)[2]?.includes("$"));
    expect(withMath.length).toBeGreaterThanOrEqual(45);
  });
});
