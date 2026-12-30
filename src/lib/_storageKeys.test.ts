import { describe, expect, it } from "vitest";
import {
  applySimpleQuizMastery,
  arenaStorageKey,
  isArenaSubjectSlug,
  legacyReviewToArenaStatus,
} from "./_storageKeys.js";

describe("storageKeys progress unification helpers", () => {
  it("builds stable arena keys and identifies arena subjects", () => {
    expect(arenaStorageKey("s1/matematyka")).toBe("tpg:arena:s1/matematyka");
    expect(isArenaSubjectSlug("matematyka")).toBe(true);
    expect(isArenaSubjectSlug("fizyka")).toBe(true);
    expect(isArenaSubjectSlug("podstawy-logistyki")).toBe(false);
  });

  it("maps legacy review marks to arena statuses", () => {
    expect(legacyReviewToArenaStatus("known")).toBe("mastered");
    expect(legacyReviewToArenaStatus("review")).toBe("failed");
    expect(legacyReviewToArenaStatus(null)).toBeNull();
  });

  it("advances or resets Leitner box for QuizRunner mastery sync", () => {
    const first = applySimpleQuizMastery(undefined, true, 1000);
    expect(first.box).toBe(2);
    expect(first.reps).toBe(1);
    const second = applySimpleQuizMastery(first, true, 1000);
    expect(second.box).toBe(3);
    const wrong = applySimpleQuizMastery(second, false, 1000);
    expect(wrong.box).toBe(1);
    expect(wrong.wrong).toBe(1);
  });
});
