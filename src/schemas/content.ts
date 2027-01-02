import { z } from "zod";

export const tierSchema = z.enum(["S", "A", "B", "C"]);
export type Tier = z.infer<typeof tierSchema>;
export const cheatSheetSchema = z.object({
  mode: z.enum(["formulas", "theory"]).default("formulas"),
  coreFormulas: z.array(z.string().min(1)).min(1),
  algorithmSteps: z.array(z.string().min(1)).min(1),
  pitfalls: z.array(z.string().min(1)).default([]),
});
export interface MindMapNode {
  name: string;
  children?: MindMapNode[];
}
export const mindMapNodeSchema: z.ZodType<MindMapNode> = z.lazy(() =>
  z.object({
    name: z.string().min(1),
    children: z.array(mindMapNodeSchema).optional(),
  }),
);

export const topicModuleSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(1),
  order: z.number().int().positive(),
  tier: tierSchema,
  estMinutes: z.number().int().min(5).max(180),
  summary: z.string().min(1).optional(),
  cheatSheet: cheatSheetSchema.optional(),
  interactiveReportPath: z.string().startsWith("/reports/").optional(),
  problemSetPath: z.string().optional(),
  quizPath: z.string().optional(),
  flashcardsPath: z.string().optional(),
  guidePath: z.string().optional(),
  updatedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const extraAudioSchema = z.object({
  path: z.string().startsWith("/media/"),
  title: z.string().min(1),
  durationMin: z.number().int().positive().optional(),
  publishedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export const subjectSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(1),
  shortTitle: z.string().min(1),
  mindMapPath: z.string().optional(),
  dataTablePath: z.string().optional(),
  infographicPath: z.string().startsWith("/images/").optional(),
  audioPath: z.string().startsWith("/media/").optional(),
  audioTitle: z.string().min(1).optional(),
  audioDurationMin: z.number().int().positive().optional(),
  audioPublishedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  extraAudio: z.array(extraAudioSchema).default([]),
  extraQuizPaths: z.array(z.string()).default([]),
  extraFlashcardsPaths: z.array(z.string()).default([]),
  modules: z.array(topicModuleSchema).default([]),
});

export const semesterSchema = z.object({
  slug: z.string().regex(/^s\d+$/),
  title: z.string().min(1),
  active: z.boolean().default(true),
  subjects: z.array(subjectSchema),
});

export const hubLinkSchema = z.object({
  title: z.string().min(1),
  url: z.string().url(),
  description: z.string().optional(),
});

export const catalogSchema = z.object({
  version: z.literal(1),
  updatedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  semesters: z.array(semesterSchema).min(1),
  essentials: z.array(hubLinkSchema).default([]),
});

export const strategyPromptSchema = z.object({
  options: z.array(z.string().min(1)).min(2).max(4),
  correctIndex: z.number().int().nonnegative(),
  why: z.string().min(1),
});

export const problemItemSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  statementMd: z.string().min(1),
  givenSymbols: z.array(z.string().min(1)).default([]),
  diagramId: z.string().regex(/^[a-z0-9-]+$/).optional(),
  formulasMd: z.array(z.string().min(1)).default([]),
  strategyPrompt: strategyPromptSchema.optional(),
  hints: z.array(z.string().min(1)).default([]),
  solutionStepsMd: z.array(z.string().min(1)).min(1),
  answerMd: z.string().min(1),
  sanityCheckMd: z.string().min(1).optional(),
  verificationPy: z.string().min(1).optional(),
});

export const problemSetSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(1),
  topic: z.string().min(1),
  problems: z.array(problemItemSchema).min(1),
});

export const quizQuestionSchema = z.object({
  id: z.string().min(1),
  moduleSlug: z.string().regex(/^[a-z0-9-]+$/).optional(),
  prompt: z.string().min(1),
  options: z.array(z.string().min(1)).min(2),
  correctIndex: z.number().int().nonnegative(),
  explanation: z.string().min(1),
});

export const quizSchema = z
  .object({
    schemaVersion: z.literal(1),
    title: z.string().min(1),
    topic: z.string().min(1),
    questions: z.array(quizQuestionSchema).min(1),
  })
  .refine(
    (q) => q.questions.every((item) => item.correctIndex < item.options.length),
    "correctIndex must be within options bounds",
  );

export const flashcardsSchema = z.object({
  schemaVersion: z.literal(1),
  title: z.string().min(1),
  topic: z.string().min(1),
  cards: z.array(z.object({ front: z.string().min(1), back: z.string().min(1) })).min(1),
});

export const guideSchema = z.object({
  schemaVersion: z.literal(1),
  title: z.string().min(1),
  topic: z.string().min(1),
  bodyMd: z.string().min(1),
});

export const lockEntrySchema = z.object({
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  normalizerVersion: z.string().min(1),
  kind: z.enum(["catalog", "report-html", "problem-set", "quiz", "flashcards", "guide", "media"]),
  bytes: z.number().int().nonnegative(),
});

export const lockfileSchema = z.object({
  version: z.literal(1),
  files: z.record(z.string(), lockEntrySchema),
});

export const shortQuizSchema = z.object({
  t0: z.number().nonnegative(),
  revealAt: z.number().positive(),
  t1: z.number().positive(),
  prompt: z.string().min(1),
  optA: z.string().min(1),
  optB: z.string().min(1),
  correct: z.enum(["A", "B"]),
});

export const shortItemSchema = z.object({
  id: z.string().regex(/^[a-z0-9_]+$/),
  num: z.number().int().positive(),
  subjectSlug: z.string().regex(/^[a-z0-9-]+$/),
  subjectTitle: z.string().min(1),
  moduleSlug: z.string().regex(/^[a-z0-9-]+$/).optional(),
  title: z.string().min(1),
  summary: z.string().min(1),
  durationSec: z.number().positive(),
  videoPath: z.string().startsWith("/media/"),
  posterPath: z.string().startsWith("/media/"),
  publishedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  quiz: shortQuizSchema.optional(),
});

export const shortsCatalogSchema = z.object({
  version: z.literal(1),
  items: z.array(shortItemSchema).min(1),
});

export const changelogEntrySchema = z.object({
  id: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  tag: z.enum(["NOWE", "POPRAWKA", "ULEPSZENIE"]),
  text: z.string().min(1),
  href: z.string().optional(),
});

export const changelogFileSchema = z.object({
  version: z.literal(1),
  entries: z.array(changelogEntrySchema),
});

export type Catalog = z.infer<typeof catalogSchema>;
export type ProblemSet = z.infer<typeof problemSetSchema>;
export type Quiz = z.infer<typeof quizSchema>;
export type Flashcards = z.infer<typeof flashcardsSchema>;
export type Guide = z.infer<typeof guideSchema>;
export type Lockfile = z.infer<typeof lockfileSchema>;
export type LockEntry = z.infer<typeof lockEntrySchema>;
export type ShortQuiz = z.infer<typeof shortQuizSchema>;
export type ShortItem = z.infer<typeof shortItemSchema>;
export type ShortsCatalog = z.infer<typeof shortsCatalogSchema>;
export type ChangelogEntry = z.infer<typeof changelogEntrySchema>;
export type ChangelogFile = z.infer<typeof changelogFileSchema>;
