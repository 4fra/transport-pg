import { mergeShortsQuizRaw } from "./_shortsQuiz.js";

export const SYNC_META_KEY = "tpg:_syncMeta";

export interface SyncMeta {
  dirtyAt: number;
  syncedAt: number;
}

export interface MergeSyncInput {
  localKeys: Record<string, string>;
  remoteKeys: Record<string, string>;
  localDirtyAtMs: number;
  remoteUpdatedAtMs: number;
}

export interface MergeSyncResult {
  merged: Record<string, string>;
  changedLocalKeys: string[];
  needsPush: boolean;
}

export function isSyncableKey(key: string): boolean {
  return (
    key.startsWith("tpg:") &&
    !key.startsWith("tpg:_") &&
    key !== "tpg:authNick" &&
    key !== "tpg:deviceId"
  );
}

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function mergeMastery(localRaw: string, remoteRaw: string): string | null {
  const local = parseJson(localRaw);
  const remote = parseJson(remoteRaw);
  if (!isRecord(local) || !isRecord(remote)) return null;
  const out: Record<string, unknown> = { ...remote };
  for (const [id, lVal] of Object.entries(local)) {
    const rVal = remote[id];
    if (!isRecord(rVal) || !isRecord(lVal)) {
      out[id] = lVal;
      continue;
    }
    const lReps = Number(lVal.reps ?? 0);
    const rReps = Number(rVal.reps ?? 0);
    const lDue = Number(lVal.due ?? 0);
    const rDue = Number(rVal.due ?? 0);
    if (lReps > rReps || (lReps === rReps && lDue >= rDue)) {
      out[id] = lVal;
    }
  }
  return JSON.stringify(out);
}

function mergeQuizBest(localRaw: string, remoteRaw: string): string | null {
  const local = parseJson(localRaw);
  const remote = parseJson(remoteRaw);
  if (!isRecord(local) || !isRecord(remote)) return null;
  const out: Record<string, unknown> = { ...remote };
  for (const [slug, lVal] of Object.entries(local)) {
    const rVal = remote[slug];
    if (typeof lVal === "number" && typeof rVal === "number") {
      out[slug] = Math.max(lVal, rVal);
    } else if (rVal === undefined || typeof lVal === "number") {
      out[slug] = lVal;
    }
  }
  return JSON.stringify(out);
}

function mergeArrayOrObject(localRaw: string, remoteRaw: string, remoteNewer: boolean): string | null {
  const local = parseJson(localRaw);
  const remote = parseJson(remoteRaw);
  if (Array.isArray(local) && Array.isArray(remote)) {
    const seen = new Set<string>();
    const out: unknown[] = [];
    for (const item of [...local, ...remote]) {
      const k = JSON.stringify(item);
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(item);
    }
    return JSON.stringify(out);
  }
  if (isRecord(local) && isRecord(remote)) {
    return JSON.stringify(remoteNewer ? { ...local, ...remote } : { ...remote, ...local });
  }
  return null;
}

function mergeShortsState(localRaw: string, remoteRaw: string, remoteNewer: boolean): string | null {
  const local = parseJson(localRaw);
  const remote = parseJson(remoteRaw);
  if (!isRecord(local) || !isRecord(remote)) return null;
  const lById = isRecord(local.byId) ? local.byId : {};
  const rById = isRecord(remote.byId) ? remote.byId : {};
  const mergedById: Record<string, unknown> = { ...rById };

  for (const [shortId, lEntry] of Object.entries(lById)) {
    const rEntry = rById[shortId];
    if (!isRecord(rEntry) || !isRecord(lEntry)) {
      mergedById[shortId] = lEntry;
      continue;
    }
    const lAt = Number(lEntry.lastWatchedAt ?? 0);
    const rAt = Number(rEntry.lastWatchedAt ?? 0);
    const lPct = Number(lEntry.watchedPct ?? 0);
    const rPct = Number(rEntry.watchedPct ?? 0);
    const lRew = Number(lEntry.rewatches ?? 0);
    const rRew = Number(rEntry.rewatches ?? 0);
    if (
      lAt > rAt ||
      (lAt === rAt && (lPct > rPct || (lPct === rPct && lRew >= rRew)))
    ) {
      mergedById[shortId] = lEntry;
    }
  }

  const base = remoteNewer ? remote : local;
  return JSON.stringify({ ...base, byId: mergedById });
}

function mergeShortsStreak(localRaw: string, remoteRaw: string): string | null {
  const local = parseJson(localRaw);
  const remote = parseJson(remoteRaw);
  if (!isRecord(local) || !isRecord(remote)) return null;
  const lDate = String(local.date ?? "");
  const rDate = String(remote.date ?? "");
  if (lDate > rDate) return JSON.stringify(local);
  if (rDate > lDate) return JSON.stringify(remote);
  const lLast = String(local.lastCompletedDate ?? "");
  const rLast = String(remote.lastCompletedDate ?? "");
  return JSON.stringify({
    date: lDate,
    todayCount: Math.max(Number(local.todayCount ?? 0), Number(remote.todayCount ?? 0)),
    streakDays: Math.max(Number(local.streakDays ?? 0), Number(remote.streakDays ?? 0)),
    lastCompletedDate: lLast >= rLast ? lLast : rLast,
  });
}

function mergeAudioPos(localRaw: string, remoteRaw: string, remoteNewer: boolean): string | null {
  const local = parseJson(localRaw);
  const remote = parseJson(remoteRaw);
  if (!isRecord(local) || !isRecord(remote)) return null;
  const out: Record<string, unknown> = { ...remote };
  for (const [src, lVal] of Object.entries(local)) {
    const rVal = remote[src];
    if (!isRecord(rVal) || !isRecord(lVal)) {
      if (rVal === undefined || !remoteNewer) out[src] = lVal;
      continue;
    }
    const lDone = Boolean(lVal.done);
    const rDone = Boolean(rVal.done);
    if (lDone && !rDone) {
      out[src] = { ...lVal, dur: lVal.dur ?? rVal.dur };
    } else if (rDone && !lDone) {
      out[src] = { ...rVal, dur: rVal.dur ?? lVal.dur };
    } else if (lDone && rDone) {
      out[src] = { ...rVal, ...lVal, done: true, dur: lVal.dur ?? rVal.dur };
    } else if (!remoteNewer || Number(lVal.t ?? 0) > Number(rVal.t ?? 0)) {
      out[src] = lVal;
    }
  }
  return JSON.stringify(out);
}

export function mergeSyncPayloads(input: MergeSyncInput): MergeSyncResult {
  const { localKeys, remoteKeys, localDirtyAtMs, remoteUpdatedAtMs } = input;
  const remoteNewer = remoteUpdatedAtMs > localDirtyAtMs;
  const allKeys = new Set<string>();
  for (const k of Object.keys(localKeys)) {
    if (isSyncableKey(k)) allKeys.add(k);
  }
  for (const k of Object.keys(remoteKeys)) {
    if (isSyncableKey(k)) allKeys.add(k);
  }

  const merged: Record<string, string> = {};
  const changedLocalKeys: string[] = [];
  let needsPush = false;

  for (const key of allKeys) {
    const hasLocal = Object.prototype.hasOwnProperty.call(localKeys, key);
    const hasRemote = Object.prototype.hasOwnProperty.call(remoteKeys, key);
    let value: string;

    if (hasRemote && !hasLocal) {
      value = remoteKeys[key]!;
    } else if (hasLocal && !hasRemote) {
      value = localKeys[key]!;
    } else if (localKeys[key] === remoteKeys[key]) {
      value = localKeys[key]!;
    } else {
      const localRaw = localKeys[key]!;
      const remoteRaw = remoteKeys[key]!;
      let smart: string | null = null;
      if (key === "tpg:mastery") smart = mergeMastery(localRaw, remoteRaw);
      else if (key === "tpg:quizBest") smart = mergeQuizBest(localRaw, remoteRaw);
      else if (key === "tpg:hardCards" || key === "tpg:geo:done") {
        smart = mergeArrayOrObject(localRaw, remoteRaw, remoteNewer);
      } else if (key === "tpg:shorts:state") {
        smart = mergeShortsState(localRaw, remoteRaw, remoteNewer);
      } else if (key === "tpg:shorts:streak") {
        smart = mergeShortsStreak(localRaw, remoteRaw);
      } else if (key === "tpg:shorts:quiz") {
        smart = mergeShortsQuizRaw(localRaw, remoteRaw);
      } else if (key === "tpg:audioPos") {
        smart = mergeAudioPos(localRaw, remoteRaw, remoteNewer);
      }
      value = smart ?? (remoteNewer ? remoteRaw : localRaw);
    }

    merged[key] = value;
    if (!hasLocal || localKeys[key] !== value) changedLocalKeys.push(key);
    if (!hasRemote || remoteKeys[key] !== value) needsPush = true;
  }

  if (Object.keys(merged).length !== Object.keys(remoteKeys).filter(isSyncableKey).length) {
    needsPush = true;
  }

  return { merged, changedLocalKeys, needsPush };
}
