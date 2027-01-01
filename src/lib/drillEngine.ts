export interface DrillQuestionRef {
  qid: string;
  moduleSlug: string;
}

export interface MasteryRecord {
  box: 0 | 1 | 2 | 3 | 4;
  streak: number;
  lastSeenMs: number;
  nextDueMs: number;
  wrongCount: number;
}

export type MasteryMap = Record<string, MasteryRecord>;

const DAY_MS = 86_400_000;
const LEITNER_DAYS: readonly number[] = [0, 0, 1, 3, 6];

export function intervalDaysForBox(box: number, daysUntilExam: number | null): number {
  const clamped = Math.max(0, Math.min(4, Math.floor(box)));
  const base = LEITNER_DAYS[clamped] ?? 0;
  if (daysUntilExam !== null && daysUntilExam <= 3) {
    return Math.min(base, 1);
  }
  return base;
}

export function applyAnswer(
  prev: MasteryRecord | undefined,
  correct: boolean,
  nowMs: number,
  daysUntilExam: number | null,
  examMode = false,
): MasteryRecord {
  const wrongCount = (prev?.wrongCount ?? 0) + (correct ? 0 : 1);
  if (!correct) {
    return {
      box: 1,
      streak: 0,
      lastSeenMs: nowMs,
      nextDueMs: nowMs,
      wrongCount,
    };
  }
  const nextBox = examMode && !prev ? 3 : Math.min(4, (prev?.box ?? 1) + 1);
  const finalBox = (nextBox <= 1 ? 2 : nextBox) as 0 | 1 | 2 | 3 | 4;
  const days = intervalDaysForBox(finalBox, daysUntilExam);
  return {
    box: finalBox,
    streak: (prev?.streak ?? 0) + 1,
    lastSeenMs: nowMs,
    nextDueMs: nowMs + days * DAY_MS,
    wrongCount,
  };
}

export function computePgGrade(correct: number, total: number, passThreshold = 51): string {
  if (total <= 0) return "2.0";
  const pct = (correct / total) * 100;
  if (passThreshold >= 60) {
    if (pct >= 92) return "5.0";
    if (pct >= 85) return "4.5";
    if (pct >= 78) return "4.0";
    if (pct >= 70) return "3.5";
    if (pct >= 60) return "3.0";
    return "2.0";
  }
  if (pct >= 90) return "5.0";
  if (pct >= 80) return "4.5";
  if (pct >= 70) return "4.0";
  if (pct >= 60) return "3.5";
  if (pct >= 50) return "3.0";
  return "2.0";
}

export function isMastered(rec: MasteryRecord | undefined): boolean {
  return Boolean(rec && rec.box >= 3);
}

export function computeSubjectReadiness(
  questions: readonly DrillQuestionRef[],
  mastery: MasteryMap,
): {
  mastered: number;
  total: number;
  percent: number;
  byModule: Record<string, { mastered: number; total: number }>;
} {
  const byModule: Record<string, { mastered: number; total: number }> = {};
  let mastered = 0;
  for (const q of questions) {
    const bucket = (byModule[q.moduleSlug] ??= { mastered: 0, total: 0 });
    bucket.total += 1;
    if (isMastered(mastery[q.qid])) {
      bucket.mastered += 1;
      mastered += 1;
    }
  }
  const total = questions.length;
  const percent = total > 0 ? Math.round((mastered / total) * 100) : 0;
  return { mastered, total, percent, byModule };
}

export function selectDrillBatch<T extends DrillQuestionRef>(
  questions: readonly T[],
  mastery: MasteryMap,
  nowMs: number,
  count = 8,
  moduleFilter?: string,
): T[] {
  const pool = moduleFilter ? questions.filter((q) => q.moduleSlug === moduleFilter) : [...questions];
  if (pool.length === 0) return [];
  const { byModule } = computeSubjectReadiness(pool, mastery);

  const scored = pool.map((q) => {
    const rec = mastery[q.qid];
    const modStat = byModule[q.moduleSlug] ?? { mastered: 0, total: 1 };
    const modPct = modStat.total > 0 ? modStat.mastered / modStat.total : 0;
    let tier = 3; // new
    if (rec && rec.box === 1) tier = 0; // weak
    else if (rec && rec.box === 2 && rec.nextDueMs <= nowMs) tier = 1; // due learning
    else if (rec && rec.box >= 3 && rec.nextDueMs <= nowMs) tier = 2; // due mastered
    else if (!rec) tier = 3; // new
    else if (rec.box === 2) tier = 4; // learning
    else tier = 5; // mastered
    return { q, tier, modPct, seen: rec?.lastSeenMs ?? 0 };
  });

  scored.sort((a, b) => a.tier - b.tier || a.modPct - b.modPct || a.seen - b.seen);
  const picked = scored.slice(0, Math.min(count, scored.length));

  // Interleave across modules when no filter is active
  if (moduleFilter) return picked.map((x) => x.q);
  const result: T[] = [];
  const remaining = [...picked.map((x) => x.q)];
  while (remaining.length > 0) {
    const lastMod = result[result.length - 1]?.moduleSlug;
    const altIdx = remaining.findIndex((q) => q.moduleSlug !== lastMod);
    const takeIdx = altIdx >= 0 ? altIdx : 0;
    result.push(remaining.splice(takeIdx, 1)[0]!);
  }
  return result;
}

export function requeueWrong<T>(queue: readonly T[], currentIndex: number, offset = 3): T[] {
  const item = queue[currentIndex];
  if (item === undefined) return [...queue];
  const next = [...queue];
  const insertAt = Math.min(next.length, currentIndex + 1 + offset);
  next.splice(insertAt, 0, item);
  return next;
}

export function selectExamBatch<T extends DrillQuestionRef>(
  questions: readonly T[],
  count: number,
  rng: () => number = Math.random,
): T[] {
  const target = Math.min(Math.max(0, count), questions.length);
  if (target === 0) return [];
  const buckets = new Map<string, T[]>();
  for (const q of questions) {
    const arr = buckets.get(q.moduleSlug) ?? [];
    arr.push(q);
    buckets.set(q.moduleSlug, arr);
  }
  const shuffle = <U>(arr: U[]): U[] => {
    const out = [...arr];
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      [out[i], out[j]] = [out[j]!, out[i]!];
    }
    return out;
  };
  const groups = shuffle([...buckets.values()].map((arr) => shuffle(arr)));
  const picked: T[] = [];
  let cursor = 0;
  while (picked.length < target && groups.some((g) => g.length > 0)) {
    const g = groups[cursor % groups.length]!;
    if (g.length > 0) picked.push(g.shift()!);
    cursor += 1;
  }
  return shuffle(picked);
}

export function shuffleOptions<T>(
  options: readonly T[],
  correctIndex: number,
  rng: () => number = Math.random,
): { options: T[]; correctIndex: number } {
  const order = options.map((value, idx) => ({ value, isCorrect: idx === correctIndex }));
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return {
    options: order.map((entry) => entry.value),
    correctIndex: order.findIndex((entry) => entry.isCorrect),
  };
}
