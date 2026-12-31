import type { ShortItem } from "../schemas/content.js";
import type { RadarEvent } from "../schemas/radar.js";

export type ReasonTag = "PILNE" | "HIT ROKU" | "POWTÓRKA" | "NOWE";

export interface ShortWatchEntry {
  watchedPct: number;
  lastWatchedAt: number;
  rewatches: number;
  confused: boolean;
  confusedAtIdx?: number;
}

export interface ShortsLocalState {
  byId: Record<string, ShortWatchEntry>;
  sessionAffinity: Record<string, number>;
  recentIds: string[];
  step: number;
}

export interface ShortCrowdStat {
  likes: number;
  confused: number;
  comments: number;
  views: number;
  completions: number;
  fastSkips: number;
  rewatches: number;
  myLike: boolean;
  myConfused: boolean;
}

export interface DailyStreak {
  date: string;
  todayCount: number;
  streakDays: number;
  lastCompletedDate: string;
}

export interface FeedPick {
  short: ShortItem;
  reasonTag: ReasonTag;
  score: number;
}

const DAY_MS = 86_400_000;
export const DAILY_GOAL = 5;

export function emptyLocalState(): ShortsLocalState {
  return { byId: {}, sessionAffinity: {}, recentIds: [], step: 0 };
}

export function getUrgencyBoostMap(events: RadarEvent[], nowMs = Date.now()): Record<string, number> {
  const boost: Record<string, number> = {};
  for (const ev of events) {
    if (!ev.subjectSlug) continue;
    const t = new Date(ev.allDay ? `${ev.startIso}T23:59:59+01:00` : ev.startIso).getTime();
    const days = (t - nowMs) / DAY_MS;
    if (days < -0.5) continue;
    const pts = days <= 7 ? 35 : days <= 14 ? 18 : 6;
    boost[ev.subjectSlug] = Math.max(boost[ev.subjectSlug] ?? 0, pts);
  }
  return boost;
}

export function getCrowdScore(stat?: ShortCrowdStat): number {
  if (!stat) return 0;
  const retRate = stat.views >= 3 ? stat.completions / stat.views : 0;
  const skipRate = stat.views >= 3 ? stat.fastSkips / stat.views : 0;
  return stat.likes * 3.5 + retRate * 20 - skipRate * 14 - stat.confused * 0.6;
}

function pickReason(
  short: ShortItem,
  entry: ShortWatchEntry | undefined,
  urgency: number,
  crowd: ShortCrowdStat | undefined,
  nowMs: number,
): ReasonTag {
  if (entry?.confused) return "POWTÓRKA";
  if (entry && entry.watchedPct >= 80 && nowMs - entry.lastWatchedAt >= DAY_MS) return "POWTÓRKA";
  if (urgency >= 35) return "PILNE";
  if (crowd && (crowd.likes >= 3 || (crowd.views >= 5 && crowd.completions / crowd.views >= 0.72))) {
    return "HIT ROKU";
  }
  return "NOWE";
}

export function rankNextShort(params: {
  pool: ShortItem[];
  excludeIds: Set<string>;
  recentSubjects: string[];
  slotIndex: number;
  filterSubject: string;
  urgencyMap: Record<string, number>;
  localState: ShortsLocalState;
  crowdMap: Record<string, ShortCrowdStat>;
  nowMs?: number;
}): FeedPick | null {
  const {
    pool,
    excludeIds,
    recentSubjects,
    slotIndex,
    filterSubject,
    urgencyMap,
    localState,
    crowdMap,
    nowMs = Date.now(),
  } = params;

  const candidates = pool.filter((s) => !excludeIds.has(s.id));
  if (candidates.length === 0) return null;

  const last1 = recentSubjects[recentSubjects.length - 1];
  const last2 = recentSubjects[recentSubjects.length - 2];
  const blockSubj = filterSubject === "all" && last1 && last1 === last2 ? last1 : null;
  const wantConfidence = filterSubject === "all" && slotIndex > 0 && slotIndex % 5 === 4;

  let best: FeedPick | null = null;
  for (const s of candidates) {
    const entry = localState.byId[s.id];
    const crowd = crowdMap[s.id];
    const urgency = urgencyMap[s.subjectSlug] ?? 0;
    const watched = Boolean(entry && entry.watchedPct >= 80);
    const hoursSince = entry ? (nowMs - entry.lastWatchedAt) / 3_600_000 : Infinity;

    let score = 20 + urgency + getCrowdScore(crowd);
    score += localState.sessionAffinity[s.subjectSlug] ?? 0;

    if (slotIndex < 2 && !watched) score += 16 + getCrowdScore(crowd) * 0.6;
    if (blockSubj === s.subjectSlug) score -= 45;
    if (filterSubject === "all" && last1 && last1 !== s.subjectSlug) score += 6;

    if (entry?.confused) {
      const gap = localState.step - (entry.confusedAtIdx ?? 0);
      score += gap >= 4 ? 45 : -25;
    } else if (watched) {
      if (hoursSince >= 24) score += wantConfidence ? 26 : -8;
      else score += wantConfidence ? 8 : -50;
    }

    if (localState.recentIds.slice(-3).includes(s.id)) score -= 35;
    if (entry?.rewatches) score += Math.min(8, entry.rewatches * 2);

    const tieJitter = ((s.num * 2654435761) % 97) / 100;
    score += tieJitter;

    if (!best || score > best.score) {
      best = {
        short: s,
        reasonTag: pickReason(s, entry, urgency, crowd, nowMs),
        score,
      };
    }
  }
  return best;
}

export function buildFeed(params: {
  shorts: ShortItem[];
  filterSubject: string;
  orderMode: "smart" | "linear";
  onlyUnwatched: boolean;
  startEp?: string | null;
  radarEvents: RadarEvent[];
  localState: ShortsLocalState;
  crowdMap: Record<string, ShortCrowdStat>;
  nowMs?: number;
}): FeedPick[] {
  const { shorts, filterSubject, orderMode, onlyUnwatched, startEp, radarEvents, localState, crowdMap, nowMs = Date.now() } = params;
  const urgencyMap = getUrgencyBoostMap(radarEvents, nowMs);

  let pool = filterSubject === "all" ? [...shorts] : shorts.filter((s) => s.subjectSlug === filterSubject);
  if (onlyUnwatched) {
    const unwatched = pool.filter((s) => (localState.byId[s.id]?.watchedPct ?? 0) < 80 || s.id === startEp);
    if (unwatched.length > 0) pool = unwatched;
  }

  const out: FeedPick[] = [];
  const used = new Set<string>();
  const recentSubjs: string[] = [];

  if (startEp) {
    const pinned = pool.find((s) => s.id === startEp) ?? shorts.find((s) => s.id === startEp);
    if (pinned) {
      used.add(pinned.id);
      recentSubjs.push(pinned.subjectSlug);
      out.push({
        short: pinned,
        reasonTag: pickReason(pinned, localState.byId[pinned.id], urgencyMap[pinned.subjectSlug] ?? 0, crowdMap[pinned.id], nowMs),
        score: 999,
      });
    }
  }

  if (orderMode === "linear" && filterSubject !== "all") {
    for (const s of [...pool].sort((a, b) => a.num - b.num)) {
      if (used.has(s.id)) continue;
      out.push({
        short: s,
        reasonTag: pickReason(s, localState.byId[s.id], urgencyMap[s.subjectSlug] ?? 0, crowdMap[s.id], nowMs),
        score: 0,
      });
    }
    return out;
  }

  while (used.size < pool.length) {
    const next = rankNextShort({
      pool,
      excludeIds: used,
      recentSubjects: recentSubjs,
      slotIndex: out.length,
      filterSubject,
      urgencyMap,
      localState,
      crowdMap,
      nowMs,
    });
    if (!next) break;
    used.add(next.short.id);
    recentSubjs.push(next.short.subjectSlug);
    out.push(next);
  }
  return out;
}

export function recordWatchSignal(
  state: ShortsLocalState,
  short: ShortItem,
  event: "complete" | "fast_skip" | "rewatch" | "confused_on" | "confused_off",
  nowMs = Date.now(),
): ShortsLocalState {
  const prev = state.byId[short.id] ?? { watchedPct: 0, lastWatchedAt: nowMs, rewatches: 0, confused: false };
  const byId = { ...state.byId };
  const sessionAffinity = { ...state.sessionAffinity };
  const recentIds = [...state.recentIds.filter((id) => id !== short.id), short.id].slice(-12);
  let step = state.step;

  if (event === "complete") {
    byId[short.id] = { ...prev, watchedPct: 100, lastWatchedAt: nowMs };
    sessionAffinity[short.subjectSlug] = Math.min(28, (sessionAffinity[short.subjectSlug] ?? 0) + 14);
    step += 1;
  } else if (event === "fast_skip") {
    sessionAffinity[short.subjectSlug] = Math.max(-36, (sessionAffinity[short.subjectSlug] ?? 0) - 18);
    step += 1;
  } else if (event === "rewatch") {
    byId[short.id] = { ...prev, watchedPct: 100, lastWatchedAt: nowMs, rewatches: prev.rewatches + 1 };
    sessionAffinity[short.subjectSlug] = Math.min(28, (sessionAffinity[short.subjectSlug] ?? 0) + 10);
  } else if (event === "confused_on") {
    byId[short.id] = { ...prev, confused: true, confusedAtIdx: step };
  } else if (event === "confused_off") {
    byId[short.id] = { ...prev, confused: false, confusedAtIdx: undefined };
  }
  return { byId, sessionAffinity, recentIds, step };
}

export function updateDailyStreak(prev: DailyStreak | null, todayIso: string): DailyStreak {
  const base: DailyStreak = prev ?? { date: todayIso, todayCount: 0, streakDays: 0, lastCompletedDate: "" };
  const isNewDay = base.date !== todayIso;
  const todayCount = isNewDay ? 1 : base.todayCount + 1;
  let streakDays = base.streakDays;
  let lastCompletedDate = base.lastCompletedDate;

  if (todayCount >= DAILY_GOAL && lastCompletedDate !== todayIso) {
    const yesterday = new Date(`${todayIso}T12:00:00Z`);
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    const yIso = yesterday.toISOString().slice(0, 10);
    streakDays = lastCompletedDate === yIso ? streakDays + 1 : 1;
    lastCompletedDate = todayIso;
  }
  return { date: todayIso, todayCount, streakDays, lastCompletedDate };
}
