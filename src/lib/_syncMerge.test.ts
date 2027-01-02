import { describe, expect, it } from "vitest";
import { isSyncableKey, mergeSyncPayloads } from "./_syncMerge.js";

describe("cross-device sync merge", () => {
  it("filters out local-only and metadata keys", () => {
    expect(isSyncableKey("tpg:authNick")).toBe(false);
    expect(isSyncableKey("tpg:deviceId")).toBe(false);
    expect(isSyncableKey("tpg:_syncMeta")).toBe(false);
    expect(isSyncableKey("other:key")).toBe(false);
    expect(isSyncableKey("tpg:mastery")).toBe(true);
    expect(isSyncableKey("tpg:shorts:state")).toBe(true);
    expect(isSyncableKey("tpg:arena:matematyka")).toBe(true);
  });

  it("merges mastery by max reps and keeps unique questions from both devices", () => {
    const local = {
      "tpg:mastery": JSON.stringify({
        q1: { box: 2, reps: 2, wrong: 0, due: 100 },
        q2: { box: 1, reps: 1, wrong: 1, due: 200 },
      }),
    };
    const remote = {
      "tpg:mastery": JSON.stringify({
        q1: { box: 4, reps: 5, wrong: 0, due: 900 },
        q3: { box: 3, reps: 3, wrong: 0, due: 500 },
      }),
    };
    const res = mergeSyncPayloads({
      localKeys: local,
      remoteKeys: remote,
      localDirtyAtMs: 500,
      remoteUpdatedAtMs: 100,
    });
    const merged = JSON.parse(res.merged["tpg:mastery"]!);
    expect(merged.q1.reps).toBe(5);
    expect(merged.q2.reps).toBe(1);
    expect(merged.q3.reps).toBe(3);
    expect(res.changedLocalKeys).toContain("tpg:mastery");
    expect(res.needsPush).toBe(true);
  });

  it("merges shorts state by lastWatchedAt per shortId", () => {
    const local = {
      "tpg:shorts:state": JSON.stringify({
        byId: {
          ep01: { watchedPct: 100, lastWatchedAt: 2000, rewatches: 2, confused: false },
          ep02: { watchedPct: 50, lastWatchedAt: 100, rewatches: 0, confused: false },
        },
        sessionAffinity: { logistyka: 1 },
        recentIds: ["ep01"],
        step: 2,
      }),
    };
    const remote = {
      "tpg:shorts:state": JSON.stringify({
        byId: {
          ep01: { watchedPct: 80, lastWatchedAt: 500, rewatches: 0, confused: true },
          ep02: { watchedPct: 95, lastWatchedAt: 3000, rewatches: 1, confused: false },
        },
        sessionAffinity: { geometria: 2 },
        recentIds: ["ep02"],
        step: 7,
      }),
    };
    const res = mergeSyncPayloads({
      localKeys: local,
      remoteKeys: remote,
      localDirtyAtMs: 1000,
      remoteUpdatedAtMs: 4000,
    });
    const merged = JSON.parse(res.merged["tpg:shorts:state"]!);
    expect(merged.byId.ep01.lastWatchedAt).toBe(2000);
    expect(merged.byId.ep02.lastWatchedAt).toBe(3000);
    expect(merged.step).toBe(7);
  });

  it("merges shorts streak by newer date or max counts on same day", () => {
    const sameDay = mergeSyncPayloads({
      localKeys: {
        "tpg:shorts:streak": JSON.stringify({
          date: "2026-12-31",
          todayCount: 3,
          streakDays: 2,
          lastCompletedDate: "2026-12-30",
        }),
      },
      remoteKeys: {
        "tpg:shorts:streak": JSON.stringify({
          date: "2026-12-31",
          todayCount: 5,
          streakDays: 4,
          lastCompletedDate: "2026-12-31",
        }),
      },
      localDirtyAtMs: 200,
      remoteUpdatedAtMs: 100,
    });
    const s = JSON.parse(sameDay.merged["tpg:shorts:streak"]!);
    expect(s).toEqual({
      date: "2026-12-31",
      todayCount: 5,
      streakDays: 4,
      lastCompletedDate: "2026-12-31",
    });

    const quizRes = mergeSyncPayloads({
      localKeys: {
        "tpg:shorts:quiz": JSON.stringify({
          byId: { ep01: { attempts: 1, hits: 1, lastOk: true, updatedAt: 100 } },
          streak: 1, bestStreak: 1, updatedAt: 100,
        }),
      },
      remoteKeys: {
        "tpg:shorts:quiz": JSON.stringify({
          byId: { ep01: { attempts: 2, hits: 1, lastOk: false, updatedAt: 200 } },
          streak: 0, bestStreak: 3, updatedAt: 200,
        }),
      },
      localDirtyAtMs: 100,
      remoteUpdatedAtMs: 200,
    });
    expect(JSON.parse(quizRes.merged["tpg:shorts:quiz"]!).bestStreak).toBe(3);

    const olderLocal = mergeSyncPayloads({
      localKeys: {
        "tpg:shorts:streak": JSON.stringify({
          date: "2026-12-30",
          todayCount: 5,
          streakDays: 3,
          lastCompletedDate: "2026-12-30",
        }),
      },
      remoteKeys: {
        "tpg:shorts:streak": JSON.stringify({
          date: "2026-12-31",
          todayCount: 1,
          streakDays: 3,
          lastCompletedDate: "2026-12-30",
        }),
      },
      localDirtyAtMs: 500,
      remoteUpdatedAtMs: 100,
    });
    expect(JSON.parse(olderLocal.merged["tpg:shorts:streak"]!).date).toBe("2026-12-31");
  });

  it("picks timestamp winner for generic keys and ignores authNick/deviceId", () => {
    const remoteWins = mergeSyncPayloads({
      localKeys: { "tpg:audioPos": "12", "tpg:authNick": "a" },
      remoteKeys: { "tpg:audioPos": "48", "tpg:deviceId": "x" },
      localDirtyAtMs: 100,
      remoteUpdatedAtMs: 500,
    });
    expect(remoteWins.merged).toEqual({ "tpg:audioPos": "48" });
    expect(remoteWins.changedLocalKeys).toEqual(["tpg:audioPos"]);
    expect(remoteWins.needsPush).toBe(false);

    const localWins = mergeSyncPayloads({
      localKeys: { "tpg:audioPos": "75" },
      remoteKeys: { "tpg:audioPos": "48" },
      localDirtyAtMs: 800,
      remoteUpdatedAtMs: 500,
    });
    expect(localWins.merged).toEqual({ "tpg:audioPos": "75" });
    expect(localWins.needsPush).toBe(true);
  });

  it("merges tpg:audioPos objects preserving done tracks from both devices", () => {
    const res = mergeSyncPayloads({
      localKeys: {
        "tpg:audioPos": JSON.stringify({
          "/media/a.opus": { t: 0, dur: 600, done: true },
          "/media/b.opus": { t: 120, dur: 900, done: false },
          "/media/c.opus": { t: 40, dur: 500, done: false },
        }),
      },
      remoteKeys: {
        "tpg:audioPos": JSON.stringify({
          "/media/b.opus": { t: 0, dur: 900, done: true },
          "/media/c.opus": { t: 210, dur: 500, done: false },
        }),
      },
      localDirtyAtMs: 100,
      remoteUpdatedAtMs: 500,
    });
    const merged = JSON.parse(res.merged["tpg:audioPos"]!);
    expect(merged["/media/a.opus"].done).toBe(true);
    expect(merged["/media/b.opus"].done).toBe(true);
    expect(merged["/media/c.opus"].t).toBe(210);
    expect(res.needsPush).toBe(true);
  });
});
