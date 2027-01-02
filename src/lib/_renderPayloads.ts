import { loadQuiz } from "./catalog.js";
import { renderRichText } from "./katex.js";
import { renderPhysicsDiagram } from "./physics/diagrams.js";
import type { RawArenaProblem } from "./_arenaData.js";
import type { Catalog } from "../schemas/content.js";

export interface RawDrillQuestion {
  qid: string;
  moduleSlug: string;
  moduleTitle: string;
  reportHref?: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export function renderArenaProblems(problems: RawArenaProblem[]) {
  return problems.map((p) => ({
    pid: p.pid,
    moduleSlug: p.moduleSlug,
    moduleTitle: p.moduleTitle,
    difficulty: p.difficulty,
    statementHtml: renderRichText(p.statementMd),
    givenSymbolsHtml: p.givenSymbols.map((s) => renderRichText(s)),
    diagramSvg: p.diagramId ? renderPhysicsDiagram(p.diagramId, `fbd-${p.pid.replace(/[^a-z0-9-]/gi, "-")}`) : "",
    formulasHtml: p.formulasMd.map((f) => renderRichText(f)),
    strategy: p.strategyPrompt
      ? {
          optionsHtml: p.strategyPrompt.options.map((o) => renderRichText(o)),
          correctIndex: p.strategyPrompt.correctIndex,
          whyHtml: renderRichText(p.strategyPrompt.why),
        }
      : null,
    hintsHtml: p.hints.map((h) => renderRichText(h)),
    stepsHtml: p.solutionStepsMd.map((s) => renderRichText(s)),
    answerHtml: renderRichText(p.answerMd),
    sanityCheckHtml: p.sanityCheckMd ? renderRichText(p.sanityCheckMd) : "",
  }));
}

export function loadDrillQuestions(
  semesterSlug: string,
  subject: Catalog["semesters"][number]["subjects"][number],
): RawDrillQuestion[] {
  const sorted = [...subject.modules].sort((a, b) => a.order - b.order);
  const questions: RawDrillQuestion[] = [];
  for (const mod of sorted) {
    const quiz = loadQuiz(mod.quizPath);
    if (!quiz) continue;
    quiz.questions.forEach((q) => {
      questions.push({
        qid: `${semesterSlug}/${subject.slug}/${mod.slug}:${q.id}`,
        moduleSlug: mod.slug,
        moduleTitle: mod.title,
        reportHref: mod.interactiveReportPath,
        prompt: q.prompt,
        options: q.options,
        correctIndex: q.correctIndex,
        explanation: q.explanation,
      });
    });
  }
  const modBySlug = new Map(sorted.map((m) => [m.slug, m]));
  (subject.extraQuizPaths ?? []).forEach((qp, qi) => {
    const quiz = loadQuiz(qp);
    if (!quiz) return;
    quiz.questions.forEach((q) => {
      const targetSlug =
        q.moduleSlug && modBySlug.has(q.moduleSlug)
          ? q.moduleSlug
          : modBySlug.has(quiz.topic)
            ? quiz.topic
            : (sorted[0]?.slug ?? "egzamin");
      const targetMod = modBySlug.get(targetSlug);
      questions.push({
        qid: `${semesterSlug}/${subject.slug}/extra-${qi}:${q.id}`,
        moduleSlug: targetSlug,
        moduleTitle: targetMod?.title ?? quiz.title,
        reportHref: targetMod?.interactiveReportPath,
        prompt: q.prompt,
        options: q.options,
        correctIndex: q.correctIndex,
        explanation: q.explanation,
      });
    });
  });
  return questions;
}

export function renderDrillQuestions(questions: RawDrillQuestion[]) {
  return questions.map((q) => ({
    qid: q.qid,
    moduleSlug: q.moduleSlug,
    moduleTitle: q.moduleTitle,
    reportHref: q.reportHref ?? "",
    promptHtml: renderRichText(q.prompt),
    optionsHtml: q.options.map((o) => renderRichText(o)),
    correctIndex: q.correctIndex,
    explanationHtml: renderRichText(q.explanation),
  }));
}
