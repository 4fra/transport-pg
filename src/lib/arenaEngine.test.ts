import { describe, expect, it } from "vitest";
import {
  computeArenaStats,
  countActiveLast7Days,
  emptyArenaState,
  pickDailySet,
  pickMockExamSet,
  recordArenaAttempt,
  type ArenaProblemRef,
} from "./arenaEngine.js";

const SAMPLE: ArenaProblemRef[] = [
  { pid: "m1-1", moduleSlug: "m1", difficulty: 1 },
  { pid: "m1-2", moduleSlug: "m1", difficulty: 2 },
  { pid: "m1-3", moduleSlug: "m1", difficulty: 3 },
  { pid: "m2-1", moduleSlug: "m2", difficulty: 1 },
  { pid: "m2-2", moduleSlug: "m2", difficulty: 2 },
  { pid: "m2-3", moduleSlug: "m2", difficulty: 3 },
  { pid: "m3-1", moduleSlug: "m3", difficulty: 1 },
  { pid: "m3-2", moduleSlug: "m3", difficulty: 2 },
  { pid: "m3-3", moduleSlug: "m3", difficulty: 3 },
];

describe("arenaEngine (zero-shame cumulative mastery + daily set)", () => {
  it("picks 3 interleaved problems (1 warmup, 1 standard, 1 boss) across distinct modules", () => {
    const daily = pickDailySet(SAMPLE, emptyArenaState(), "2026-12-30");
    expect(daily.length).toBe(3);
    expect(daily.map((p) => p.difficulty)).toEqual([1, 2, 3]);
    expect(new Set(daily.map((p) => p.moduleSlug)).size).toBe(3);
    // Deterministic for the same day
    expect(pickDailySet(SAMPLE, emptyArenaState(), "2026-12-30").map((p) => p.pid)).toEqual(
      daily.map((p) => p.pid),
    );
  });

  it("tracks cumulative mastery and rolling 7-day consistency without resetting after missed days", () => {
    let s = emptyArenaState();
    s = recordArenaAttempt(s, "m1-1", "solo", "2026-12-26");
    s = recordArenaAttempt(s, "m2-2", "hint", "2026-12-28");
    s = recordArenaAttempt(s, "m3-3", "fail", "2026-12-30");
    s = recordArenaAttempt(s, "m1-2", "solo", "2026-12-30");

    // 3 distinct active days within last 7 (26, 28, 30) despite skipped 27 and 29
    expect(countActiveLast7Days(s, "2026-12-30")).toBe(3);
    const st = computeArenaStats(SAMPLE, s, "2026-12-30");
    expect(st.mastered).toBe(2);
    expect(st.failedCount).toBe(1);
    expect(st.todayCount).toBe(1);
    expect(st.active7).toBe(3);
    // Previously mastered stays mastered if re-done with hint later
    const afterHint = recordArenaAttempt(s, "m1-1", "hint", "2026-12-30");
    expect(afterHint.records["m1-1"]?.status).toBe("mastered");
  });

  it("supports mutedModules exclusion and per-module daily 3-problem sets", () => {
    const muted = { ...emptyArenaState(), mutedModules: ["m1"] };
    const globalPick = pickDailySet(SAMPLE, muted, "2026-12-30");
    expect(globalPick.length).toBe(3);
    expect(globalPick.some((p) => p.moduleSlug === "m1")).toBe(false);

    const modPick = pickDailySet(SAMPLE, muted, "2026-12-30", { moduleSlug: "m1" });
    expect(modPick.map((p) => p.difficulty)).toEqual([1, 2, 3]);
    expect(modPick.every((p) => p.moduleSlug === "m1")).toBe(true);

    const fivePick = pickDailySet(SAMPLE, emptyArenaState(), "2026-12-30", { count: 5 });
    expect(fivePick.length).toBe(5);
    expect(fivePick.map((p) => p.difficulty)).toEqual([1, 1, 2, 2, 3]);

    const reroll = pickDailySet(SAMPLE, emptyArenaState(), "2026-12-30", { count: 3, salt: 7 });
    expect(reroll.length).toBe(3);

    // Preserves mutedModules (including explicit empty array) across attempts
    const afterMutedAttempt = recordArenaAttempt(muted, "m2-1", "solo", "2026-12-30");
    expect(afterMutedAttempt.mutedModules).toEqual(["m1"]);
    const afterUnmutedAttempt = recordArenaAttempt({ ...emptyArenaState(), mutedModules: [] }, "m1-1", "solo", "2026-12-30");
    expect(afterUnmutedAttempt.mutedModules).toEqual([]);
  });

  it("picks 4 kolokwium-level mock exam tasks for all 3 presets", () => {
    const mk = (slug: string): ArenaProblemRef[] => [1, 2, 3].map((d) => ({
      pid: `${slug}-${d}`,
      moduleSlug: slug,
      difficulty: d as 1 | 2 | 3,
    }));
    const bank = [
      ...mk("kinematyka"),
      ...mk("dynamika"),
      ...mk("zasady-zachowania"),
      ...mk("bryla-sztywna"),
      ...mk("ruch-drgajacy"),
      ...mk("fale-mechaniczne"),
    ];
    const k1 = pickMockExamSet(bank, "kolokwium-1", 0);
    expect(k1.map((p) => p.moduleSlug)).toEqual(["kinematyka", "dynamika", "zasady-zachowania", "bryla-sztywna"]);
    expect(k1.every((p) => p.difficulty === 3)).toBe(true);

    const k2 = pickMockExamSet(bank, "kolokwium-2", 0);
    expect(k2.length).toBe(4);
    expect(k2.filter((p) => p.moduleSlug === "ruch-drgajacy").length).toBe(2);
    expect(k2.filter((p) => p.moduleSlug === "fale-mechaniczne").length).toBe(2);

    const all = pickMockExamSet(bank, "all", 3);
    expect(all.length).toBe(4);
    expect(new Set(all.map((p) => p.moduleSlug)).size).toBe(4);
  });
});
