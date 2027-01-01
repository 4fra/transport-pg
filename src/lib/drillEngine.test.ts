import { describe, expect, it } from "vitest";
import {
  applyAnswer,
  computePgGrade,
  computeSubjectReadiness,
  intervalDaysForBox,
  requeueWrong,
  selectDrillBatch,
  selectExamBatch,
  shuffleOptions,
} from "./drillEngine.js";

describe("drillEngine", () => {
  it("computes Polish PG grades accurately", () => {
    expect(computePgGrade(4, 10)).toBe("2.0");
    expect(computePgGrade(5, 10)).toBe("3.0");
    expect(computePgGrade(6, 10)).toBe("3.5");
    expect(computePgGrade(7, 10)).toBe("4.0");
    expect(computePgGrade(8, 10)).toBe("4.5");
    expect(computePgGrade(9, 10)).toBe("5.0");
  });

  it("computes Polish PG grades accurately for 60% pass threshold", () => {
    expect(computePgGrade(11, 20, 60)).toBe("2.0");
    expect(computePgGrade(12, 20, 60)).toBe("3.0");
    expect(computePgGrade(14, 20, 60)).toBe("3.5");
    expect(computePgGrade(16, 20, 60)).toBe("4.0");
    expect(computePgGrade(17, 20, 60)).toBe("4.5");
    expect(computePgGrade(19, 20, 60)).toBe("5.0");
  });

  it("samples stratified exam batches evenly across modules without duplicates", () => {
    const mods = ["m1", "m2", "m3", "m4"];
    const pool = mods.flatMap((m) =>
      Array.from({ length: 10 }, (_, i) => ({ qid: `${m}:${i}`, moduleSlug: m })),
    );
    const batch = selectExamBatch(pool, 20, () => 0.42);
    expect(batch).toHaveLength(20);
    expect(new Set(batch.map((q) => q.qid)).size).toBe(20);
    for (const m of mods) {
      expect(batch.filter((q) => q.moduleSlug === m)).toHaveLength(5);
    }
  });

  it("compresses Leitner intervals when exam is within 3 days", () => {
    expect(intervalDaysForBox(4, 13)).toBe(6);
    expect(intervalDaysForBox(4, 2)).toBe(1);
    expect(intervalDaysForBox(3, 3)).toBe(1);
  });

  it("prioritizes weak questions, interleaves modules, and requeues wrong items 3 slots later", () => {
    const qs = [
      { qid: "a1", moduleSlug: "m1" },
      { qid: "a2", moduleSlug: "m1" },
      { qid: "b1", moduleSlug: "m2" },
      { qid: "b2", moduleSlug: "m2" },
    ];
    const now = 1_000_000;
    const mastery = {
      a1: applyAnswer(undefined, true, now, 10, true), // box 3 (mastered)
      a2: applyAnswer(undefined, false, now, 10), // box 1 (weak)
    };
    const batch = selectDrillBatch(qs, mastery, now, 4);
    expect(batch[0]?.qid).toBe("a2");
    expect(batch[1]?.moduleSlug).not.toBe(batch[0]?.moduleSlug);

    const readiness = computeSubjectReadiness(qs, mastery);
    expect(readiness.mastered).toBe(1);
    expect(readiness.total).toBe(4);
    expect(readiness.percent).toBe(25);

    const requeued = requeueWrong(["q1", "q2", "q3", "q4", "q5"], 0, 3);
    expect(requeued).toEqual(["q1", "q2", "q3", "q4", "q1", "q5"]);
  });

  it("shuffles answer options while preserving the exact correct answer", () => {
    const original = ["Poprawna", "Bledna 1", "Bledna 2", "Bledna 3"];
    // Deterministic RNG returning 0 forces every element to rotate to a new position
    const res = shuffleOptions(original, 0, () => 0);
    expect(res.options).toHaveLength(4);
    expect(res.options[res.correctIndex]).toBe("Poprawna");
    expect(res.correctIndex).not.toBe(0);
    expect(new Set(res.options)).toEqual(new Set(original));
    expect(original[0]).toBe("Poprawna");
  });
});
