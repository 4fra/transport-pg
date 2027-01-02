export interface ArenaProblemRef {
  pid: string;
  moduleSlug: string;
  difficulty: 1 | 2 | 3;
}

export type ArenaOutcome = "solo" | "hint" | "fail";

export interface ArenaRecord {
  status: "mastered" | "learning" | "failed";
  attempts: number;
  lastDate: string;
  nextDueDate: string;
}

export interface ArenaState {
  records: Record<string, ArenaRecord>;
  activeDates: string[];
  dailyDone: Record<string, string[]>;
  mutedModules?: string[];
}

export function emptyArenaState(): ArenaState {
  return { records: {}, activeDates: [], dailyDone: {}, mutedModules: [] };
}

export function addDaysIso(dateStr: string, days: number): string {
  const [y = 2026, m = 1, d = 1] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function recordArenaAttempt(
  state: ArenaState,
  pid: string,
  outcome: ArenaOutcome,
  dateStr: string,
): ArenaState {
  const prev = state.records[pid];
  const nextStatus: ArenaRecord["status"] =
    outcome === "solo" ? "mastered" : outcome === "hint" ? "learning" : "failed";
  const nextDueDate =
    outcome === "solo" ? addDaysIso(dateStr, 4) : outcome === "hint" ? addDaysIso(dateStr, 1) : dateStr;

  const activeDates = state.activeDates.includes(dateStr)
    ? state.activeDates
    : [...state.activeDates, dateStr].slice(-30);

  const prevToday = state.dailyDone[dateStr] ?? [];
  const todayList =
    outcome === "fail" || prevToday.includes(pid) ? prevToday : [...prevToday, pid];

  return {
    records: {
      ...state.records,
      [pid]: {
        status: prev?.status === "mastered" && outcome === "hint" ? "mastered" : nextStatus,
        attempts: (prev?.attempts ?? 0) + 1,
        lastDate: dateStr,
        nextDueDate,
      },
    },
    activeDates,
    dailyDone: { ...state.dailyDone, [dateStr]: todayList },
    ...(state.mutedModules !== undefined ? { mutedModules: state.mutedModules } : {}),
  };
}

export function countActiveLast7Days(state: ArenaState, dateStr: string): number {
  const window = new Set<string>();
  for (let i = 0; i < 7; i += 1) {
    window.add(addDaysIso(dateStr, -i));
  }
  let count = 0;
  for (const d of state.activeDates) {
    if (window.has(d)) count += 1;
  }
  return count;
}

export function computeArenaStats(
  problems: readonly ArenaProblemRef[],
  state: ArenaState,
  dateStr: string,
): {
  mastered: number;
  total: number;
  percent: number;
  active7: number;
  todayCount: number;
  failedCount: number;
  byModule: Record<string, { mastered: number; total: number }>;
} {
  const byModule: Record<string, { mastered: number; total: number }> = {};
  let mastered = 0;
  let failedCount = 0;
  for (const p of problems) {
    const b = (byModule[p.moduleSlug] ??= { mastered: 0, total: 0 });
    b.total += 1;
    const rec = state.records[p.pid];
    if (rec?.status === "mastered") {
      mastered += 1;
      b.mastered += 1;
    } else if (rec?.status === "failed") {
      failedCount += 1;
    }
  }
  const total = problems.length;
  const percent = total > 0 ? Math.round((mastered / total) * 100) : 0;
  const active7 = countActiveLast7Days(state, dateStr);
  const validIds = new Set(problems.map((p) => p.pid));
  const todayCount = (state.dailyDone[dateStr] ?? []).filter((id) => validIds.has(id)).length;
  return { mastered, total, percent, active7, todayCount, failedCount, byModule };
}

export function pickDailySet<T extends ArenaProblemRef>(
  problems: readonly T[],
  state: ArenaState,
  dateStr: string,
  opts: { moduleSlug?: string; count?: 3 | 5; salt?: number } = {},
): T[] {
  const { moduleSlug, count = 3, salt = 0 } = opts;
  const muted = new Set(state.mutedModules ?? []);
  const scoped = moduleSlug
    ? problems.filter((p) => p.moduleSlug === moduleSlug)
    : problems.filter((p) => !muted.has(p.moduleSlug));
  if (scoped.length === 0) return [];
  const seed = hashSeed(`${dateStr}:${moduleSlug ?? "all"}:${salt}`);
  const rank = (p: T, slot: number): number => {
    const rec = state.records[p.pid];
    const prio =
      salt > 0 ? 0 : rec?.status === "failed" ? 0 : !rec ? 1 : rec.status === "learning" && rec.nextDueDate <= dateStr ? 2 : 3;
    return prio * 1_000_000 + (hashSeed(`${p.pid}:${seed}:${slot}`) % 999_999);
  };

  const targets: (1 | 2 | 3)[] = count === 5 ? [1, 1, 2, 2, 3] : [1, 2, 3];
  const chosen: T[] = [];
  const usedIds = new Set<string>();
  const usedMods = new Set<string>();

  for (let slot = 0; slot < targets.length; slot += 1) {
    const targetDiff = targets[slot]!;
    const candidates = scoped.filter((p) => p.difficulty === targetDiff && !usedIds.has(p.pid));
    if (candidates.length === 0) continue;
    const diffMod = moduleSlug ? candidates : candidates.filter((p) => !usedMods.has(p.moduleSlug));
    const pool = diffMod.length > 0 ? diffMod : candidates;
    pool.sort((a, b) => rank(a, slot) - rank(b, slot));
    const pick = pool[0]!;
    chosen.push(pick);
    usedIds.add(pick.pid);
    usedMods.add(pick.moduleSlug);
  }

  return chosen;
}

export type MockExamPreset = "kolokwium-1" | "kolokwium-2" | "all";

const K1_SLUGS = ["kinematyka", "dynamika", "zasady-zachowania", "bryla-sztywna"];

export function pickMockExamSet<T extends ArenaProblemRef>(
  problems: readonly T[],
  preset: MockExamPreset,
  salt = 0,
): T[] {
  const seed = hashSeed(`mock:${preset}:${salt}`);
  const order = (a: T, b: T) =>
    b.difficulty - a.difficulty || (hashSeed(`${a.pid}:${seed}`) % 999_999) - (hashSeed(`${b.pid}:${seed}`) % 999_999);
  const pickFrom = (slug: string, count: number, used: Set<string>): T[] => {
    const pool = problems.filter((p) => p.moduleSlug === slug && !used.has(p.pid)).sort(order);
    const picked = pool.slice(0, count);
    picked.forEach((p) => used.add(p.pid));
    return picked;
  };
  const used = new Set<string>();
  if (preset === "kolokwium-1") return K1_SLUGS.flatMap((slug) => pickFrom(slug, 1, used));
  if (preset === "kolokwium-2") {
    return [...pickFrom("ruch-drgajacy", 2, used), ...pickFrom("fale-mechaniczne", 2, used)];
  }
  const slugs = [...new Set(problems.map((p) => p.moduleSlug))].sort(
    (a, b) => (hashSeed(`${a}:${seed}`) % 999_999) - (hashSeed(`${b}:${seed}`) % 999_999),
  );
  return slugs.slice(0, 4).flatMap((slug) => pickFrom(slug, 1, used));
}
