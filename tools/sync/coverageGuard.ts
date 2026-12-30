import fs from "node:fs";
import path from "node:path";
import type { Catalog } from "../../src/schemas/content.js";

export interface CoverageIssue {
  scope: string;
  message: string;
}

export function checkCatalogCoverage(
  catalog: Catalog,
  rootDir: string,
  options: { strict?: boolean } = {},
): CoverageIssue[] {
  const issues: CoverageIssue[] = [];
  const seenQuizzes = new Map<string, string>();

  for (const sem of catalog.semesters) {
    for (const subj of sem.subjects) {
      const subjScope = `${sem.slug}/${subj.slug}`;
      if (options.strict) {
        if (subj.modules.length < 3) {
          issues.push({ scope: subjScope, message: `expected >= 3 modules, found ${subj.modules.length}` });
        }
        if (!subj.mindMapPath || !fs.existsSync(path.join(rootDir, subj.mindMapPath))) {
          issues.push({ scope: subjScope, message: `missing mindMapPath: ${subj.mindMapPath ?? "(unset)"}` });
        }
        if (!subj.dataTablePath || !fs.existsSync(path.join(rootDir, subj.dataTablePath))) {
          issues.push({ scope: subjScope, message: `missing dataTablePath: ${subj.dataTablePath ?? "(unset)"}` });
        }
        const hasFlashcards = subj.modules.some(
          (m) => m.flashcardsPath && fs.existsSync(path.join(rootDir, m.flashcardsPath)),
        );
        if (!hasFlashcards) {
          issues.push({ scope: subjScope, message: "missing flashcard deck in subject" });
        }
      }

      for (const mod of subj.modules) {
        const modScope = `${subjScope}/${mod.slug}`;
        if (!mod.cheatSheet) {
          issues.push({ scope: modScope, message: "missing cheatSheet" });
        }
        if (!mod.interactiveReportPath) {
          issues.push({ scope: modScope, message: "missing interactiveReportPath" });
        } else {
          const reportAbs = path.join(rootDir, "public", mod.interactiveReportPath.replace(/^\//, ""));
          if (!fs.existsSync(reportAbs)) {
            issues.push({ scope: modScope, message: `missing report file: ${mod.interactiveReportPath}` });
          }
        }
        if (!mod.quizPath) {
          issues.push({ scope: modScope, message: "missing quizPath" });
        } else {
          const quizAbs = path.join(rootDir, mod.quizPath);
          if (!fs.existsSync(quizAbs)) {
            issues.push({ scope: modScope, message: `missing quiz file: ${mod.quizPath}` });
          }
          const prev = seenQuizzes.get(mod.quizPath);
          if (prev) {
            issues.push({ scope: modScope, message: `duplicate quizPath shared with ${prev}: ${mod.quizPath}` });
          } else {
            seenQuizzes.set(mod.quizPath, modScope);
          }
        }
      }
    }
  }
  return issues;
}
