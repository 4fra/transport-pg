export interface ShortsQuizEntry {
  attempts: number;
  hits: number;
  lastOk: boolean;
  updatedAt: number;
}

export interface ShortsQuizState {
  byId: Record<string, ShortsQuizEntry>;
  streak: number;
  bestStreak: number;
  updatedAt: number;
}

export interface ShortsQuizStats {
  answered: number;
  totalHits: number;
  totalAttempts: number;
  streak: number;
  bestStreak: number;
}

export function emptyShortsQuizState(): ShortsQuizState {
  return { byId: {}, streak: 0, bestStreak: 0, updatedAt: 0 };
}

export function recordShortQuizAnswer(
  state: ShortsQuizState,
  shortId: string,
  ok: boolean,
  nowMs = Date.now(),
): ShortsQuizState {
  const prev = state.byId[shortId];
  const nextStreak = ok ? state.streak + 1 : 0;
  return {
    byId: {
      ...state.byId,
      [shortId]: {
        attempts: (prev?.attempts ?? 0) + 1,
        hits: (prev?.hits ?? 0) + (ok ? 1 : 0),
        lastOk: ok,
        updatedAt: nowMs,
      },
    },
    streak: nextStreak,
    bestStreak: Math.max(state.bestStreak, nextStreak),
    updatedAt: nowMs,
  };
}

export function getShortQuizStats(state: ShortsQuizState): ShortsQuizStats {
  let answered = 0;
  let totalHits = 0;
  let totalAttempts = 0;
  for (const e of Object.values(state.byId)) {
    if (!e) continue;
    answered += 1;
    totalHits += Number(e.hits ?? 0);
    totalAttempts += Number(e.attempts ?? 0);
  }
  return {
    answered,
    totalHits,
    totalAttempts,
    streak: state.streak,
    bestStreak: state.bestStreak,
  };
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function mergeShortsQuizRaw(localRaw: string, remoteRaw: string): string | null {
  let local: unknown;
  let remote: unknown;
  try {
    local = JSON.parse(localRaw);
    remote = JSON.parse(remoteRaw);
  } catch {
    return null;
  }
  if (!isRecord(local) || !isRecord(remote)) return null;
  const lById = isRecord(local.byId) ? local.byId : {};
  const rById = isRecord(remote.byId) ? remote.byId : {};
  const byId: Record<string, ShortsQuizEntry> = {};
  const allIds = new Set([...Object.keys(lById), ...Object.keys(rById)]);
  for (const id of allIds) {
    const l = isRecord(lById[id]) ? lById[id] : null;
    const r = isRecord(rById[id]) ? rById[id] : null;
    if (l && !r) {
      byId[id] = {
        attempts: Number(l.attempts ?? 0),
        hits: Number(l.hits ?? 0),
        lastOk: Boolean(l.lastOk),
        updatedAt: Number(l.updatedAt ?? 0),
      };
    } else if (r && !l) {
      byId[id] = {
        attempts: Number(r.attempts ?? 0),
        hits: Number(r.hits ?? 0),
        lastOk: Boolean(r.lastOk),
        updatedAt: Number(r.updatedAt ?? 0),
      };
    } else if (l && r) {
      const lAt = Number(l.updatedAt ?? 0);
      const rAt = Number(r.updatedAt ?? 0);
      byId[id] = {
        attempts: Math.max(Number(l.attempts ?? 0), Number(r.attempts ?? 0)),
        hits: Math.max(Number(l.hits ?? 0), Number(r.hits ?? 0)),
        lastOk: lAt >= rAt ? Boolean(l.lastOk) : Boolean(r.lastOk),
        updatedAt: Math.max(lAt, rAt),
      };
    }
  }
  const lUp = Number(local.updatedAt ?? 0);
  const rUp = Number(remote.updatedAt ?? 0);
  return JSON.stringify({
    byId,
    streak: lUp >= rUp ? Number(local.streak ?? 0) : Number(remote.streak ?? 0),
    bestStreak: Math.max(Number(local.bestStreak ?? 0), Number(remote.bestStreak ?? 0)),
    updatedAt: Math.max(lUp, rUp),
  });
}
