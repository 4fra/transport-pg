import { loadProblemSet } from "./catalog.js";
import type { Catalog } from "../schemas/content.js";

export interface RawArenaProblem {
  pid: string;
  moduleSlug: string;
  moduleTitle: string;
  difficulty: 1 | 2 | 3;
  statementMd: string;
  givenSymbols: string[];
  diagramId?: string;
  formulasMd: string[];
  strategyPrompt?: {
    options: string[];
    correctIndex: number;
    why: string;
  };
  hints: string[];
  solutionStepsMd: string[];
  answerMd: string;
  sanityCheckMd?: string;
}

export interface ArenaModuleRow {
  slug: string;
  title: string;
  order: number;
  tier: string;
  href: string;
  reportHref?: string;
  pCount: number;
}

export function loadArenaData(
  semesterSlug: string,
  subject: Catalog["semesters"][number]["subjects"][number],
): {
  arenaProblems: RawArenaProblem[];
  arenaModRows: ArenaModuleRow[];
  problemCount: number;
} {
  const sorted = [...subject.modules].sort((a, b) => a.order - b.order);
  const arenaProblems: RawArenaProblem[] = [];
  const seen = new Set<string>();
  let problemCount = 0;

  for (const m of sorted) {
    const ps = loadProblemSet(m.problemSetPath);
    if (!ps) continue;
    problemCount += ps.problems.length;
    for (const p of ps.problems) {
      const pid = `${m.slug}:${p.id}`;
      if (seen.has(pid)) continue;
      seen.add(pid);
      arenaProblems.push({
        pid,
        moduleSlug: m.slug,
        moduleTitle: m.title,
        difficulty: p.difficulty,
        statementMd: p.statementMd,
        givenSymbols: p.givenSymbols ?? [],
        diagramId: p.diagramId,
        formulasMd: p.formulasMd ?? [],
        strategyPrompt: p.strategyPrompt,
        hints: p.hints ?? [],
        solutionStepsMd: p.solutionStepsMd,
        answerMd: p.answerMd,
        sanityCheckMd: p.sanityCheckMd,
      });
    }
  }

  const arenaModRows: ArenaModuleRow[] = sorted.map((mod) => {
    const ps = loadProblemSet(mod.problemSetPath);
    return {
      slug: mod.slug,
      title: mod.title,
      order: mod.order,
      tier: mod.tier,
      href: `/${semesterSlug}/${subject.slug}/${mod.slug}`,
      reportHref: mod.interactiveReportPath,
      pCount: ps ? ps.problems.length : 0,
    };
  });

  return { arenaProblems, arenaModRows, problemCount };
}
