import fs from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import {
  catalogSchema,
  changelogFileSchema,
  flashcardsSchema,
  mindMapNodeSchema,
  problemSetSchema,
  quizSchema,
  shortsCatalogSchema,
  type Catalog,
  type ChangelogFile,
  type Flashcards,
  type MindMapNode,
  type ProblemSet,
  type Quiz,
  type ShortsCatalog,
} from "../schemas/content.js";

const ROOT = process.cwd();

let cachedCatalog: Catalog | null = null;

export function loadCatalog(): Catalog {
  if (cachedCatalog) return cachedCatalog;
  const raw = fs.readFileSync(path.join(ROOT, "content/catalog.yaml"), "utf8");
  cachedCatalog = catalogSchema.parse(parseYaml(raw));
  return cachedCatalog;
}

function readJsonFile(relPath: string | undefined): unknown | null {
  if (!relPath) return null;
  const abs = path.join(ROOT, relPath);
  if (!fs.existsSync(abs)) return null;
  return JSON.parse(fs.readFileSync(abs, "utf8"));
}

export function loadProblemSet(relPath: string | undefined): ProblemSet | null {
  const data = readJsonFile(relPath);
  return data ? problemSetSchema.parse(data) : null;
}

export function loadQuiz(relPath: string | undefined): Quiz | null {
  const data = readJsonFile(relPath);
  return data ? quizSchema.parse(data) : null;
}

export function loadFlashcards(relPath: string | undefined): Flashcards | null {
  const data = readJsonFile(relPath);
  return data ? flashcardsSchema.parse(data) : null;
}

export function loadMindMap(relPath: string | undefined): MindMapNode | null {
  const data = readJsonFile(relPath);
  return data ? mindMapNodeSchema.parse(data) : null;
}

export function loadShorts(): ShortsCatalog {
  const data = readJsonFile("content/shorts.json");
  return data ? shortsCatalogSchema.parse(data) : { version: 1, items: [] };
}

export function loadChangelog(): ChangelogFile {
  const abs = path.join(ROOT, "content/changelog.yaml");
  if (!fs.existsSync(abs)) return { version: 1, entries: [] };
  const raw = fs.readFileSync(abs, "utf8");
  return changelogFileSchema.parse(parseYaml(raw));
}

export function loadDataTableCsv(relPath: string | undefined): string[][] | null {
  if (!relPath) return null;
  const abs = path.join(ROOT, relPath);
  if (!fs.existsSync(abs)) return null;
  const raw = fs.readFileSync(abs, "utf8").replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (inQuotes) {
      if (ch === '"' && raw[i + 1] === '"') { field += '"'; i += 1; }
      else if (ch === '"') inQuotes = false;
      else field += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && raw[i + 1] === "\n") i += 1;
      row.push(field.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

export interface RecentItem {
  semesterSlug: string;
  subjectSlug: string;
  subjectTitle: string;
  moduleSlug: string;
  moduleTitle: string;
  tier: string;
  updatedAt: string;
}

export function getRecentModules(catalog: Catalog, limit = 5): RecentItem[] {
  const items: RecentItem[] = [];
  for (const sem of catalog.semesters) {
    for (const subj of sem.subjects) {
      for (const mod of subj.modules) {
        items.push({
          semesterSlug: sem.slug,
          subjectSlug: subj.slug,
          subjectTitle: subj.title,
          moduleSlug: mod.slug,
          moduleTitle: mod.title,
          tier: mod.tier,
          updatedAt: mod.updatedAt,
        });
      }
    }
  }
  return items
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.moduleTitle.localeCompare(b.moduleTitle))
    .slice(0, limit);
}

export function countSubjectArtifacts(subj: Catalog["semesters"][number]["subjects"][number]): {
  modules: number;
  problems: number;
  quizzes: number;
  flashcards: number;
  audio: number;
} {
  let problems = 0;
  let quizzes = 0;
  let flashcards = 0;
  for (const mod of subj.modules) {
    const ps = loadProblemSet(mod.problemSetPath);
    if (ps) problems += ps.problems.length;
    const q = loadQuiz(mod.quizPath);
    if (q) quizzes += q.questions.length;
    const fc = loadFlashcards(mod.flashcardsPath);
    if (fc) flashcards += fc.cards.length;
  }
  const audio = (subj.audioPath ? 1 : 0) + (subj.extraAudio?.length ?? 0);
  return { modules: subj.modules.length, problems, quizzes, flashcards, audio };
}
