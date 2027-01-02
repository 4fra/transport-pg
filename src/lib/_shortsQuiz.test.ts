import { describe, expect, it } from "vitest";
import {
  emptyShortsQuizState,
  getShortQuizStats,
  mergeShortsQuizRaw,
  recordShortQuizAnswer,
} from "./_shortsQuiz.js";

describe("shortsQuiz", () => {
  it("tracks hits, misses, streak reset, and bestStreak", () => {
    let st = emptyShortsQuizState();
    st = recordShortQuizAnswer(st, "ep01_logistyka_7w", true, 100);
    st = recordShortQuizAnswer(st, "ep02_logistyka_3przeplywy", true, 200);
    expect(st.streak).toBe(2);
    expect(st.bestStreak).toBe(2);

    st = recordShortQuizAnswer(st, "ep03_logistyka_4fazy", false, 300);
    expect(st.streak).toBe(0);
    expect(st.bestStreak).toBe(2);
    expect(st.byId["ep03_logistyka_4fazy"]?.lastOk).toBe(false);

    st = recordShortQuizAnswer(st, "ep03_logistyka_4fazy", true, 400);
    expect(st.streak).toBe(1);
    expect(st.byId["ep03_logistyka_4fazy"]?.attempts).toBe(2);
    expect(st.byId["ep03_logistyka_4fazy"]?.hits).toBe(1);

    const stats = getShortQuizStats(st);
    expect(stats.answered).toBe(3);
    expect(stats.totalHits).toBe(3);
    expect(stats.totalAttempts).toBe(4);
  });

  it("merges cross-device quiz states without losing progress", () => {
    const local = JSON.stringify({
      byId: {
        ep01: { attempts: 2, hits: 1, lastOk: true, updatedAt: 500 },
        ep02: { attempts: 1, hits: 1, lastOk: true, updatedAt: 300 },
      },
      streak: 3,
      bestStreak: 4,
      updatedAt: 500,
    });
    const remote = JSON.stringify({
      byId: {
        ep01: { attempts: 3, hits: 2, lastOk: false, updatedAt: 400 },
        ep03: { attempts: 1, hits: 0, lastOk: false, updatedAt: 600 },
      },
      streak: 0,
      bestStreak: 5,
      updatedAt: 600,
    });
    const merged = JSON.parse(mergeShortsQuizRaw(local, remote)!);
    expect(merged.byId.ep01.attempts).toBe(3);
    expect(merged.byId.ep01.hits).toBe(2);
    expect(merged.byId.ep01.lastOk).toBe(true);
    expect(merged.byId.ep02.hits).toBe(1);
    expect(merged.byId.ep03.attempts).toBe(1);
    expect(merged.streak).toBe(0);
    expect(merged.bestStreak).toBe(5);
    expect(merged.updatedAt).toBe(600);
  });
});
