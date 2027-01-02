export const MASTERY_KEY = "tpg:mastery";
export const REVIEW_LEGACY_KEY = "tpg:review";
export const QUIZ_BEST_KEY = "tpg:quizBest";
export const HARD_CARDS_KEY = "tpg:hardCards";
export const AUDIO_RATE_KEY = "tpg:audioRate";
export const AUDIO_POS_KEY = "tpg:audioPos";
export const AUDIO_AUTO_NEXT_KEY = "tpg:audioAutoNext";
export const LAST_VISITED_KEY = "tpg:lastVisited";
export const GEO_DONE_KEY = "tpg:geo:done";
export const GEO_TUT_CLOSED_KEY = "tpg:geo:tutClosed";
export const SHORTS_STATE_KEY = "tpg:shorts:state";
export const SHORTS_STREAK_KEY = "tpg:shorts:streak";
export const SHORTS_PREFS_KEY = "tpg:shorts:prefs";
export const SHORTS_QUIZ_KEY = "tpg:shorts:quiz";
export const DEVICE_ID_KEY = "tpg:deviceId";
export const GUEST_NICK_KEY = "tpg:guestNick";
export const AUTH_NICK_KEY = "tpg:authNick";

export function arenaStorageKey(subjectKey: string): string {
  return `tpg:arena:${subjectKey}`;
}

export function isArenaSubjectSlug(slug: string): boolean {
  return slug === "matematyka" || slug === "fizyka";
}

export function legacyReviewToArenaStatus(
  mark: string | null | undefined,
): "mastered" | "failed" | null {
  if (mark === "known") return "mastered";
  if (mark === "review") return "failed";
  return null;
}

export function applySimpleQuizMastery(
  prev: { box?: number; reps?: number; wrong?: number; due?: number } | undefined,
  ok: boolean,
  nowMs = Date.now(),
): { box: number; reps: number; wrong: number; due: number } {
  const prevBox = prev?.box ?? 1;
  const box = ok ? Math.min(4, prevBox + 1) : 1;
  const days = box === 1 ? 0 : box === 2 ? 1 : box === 3 ? 3 : 7;
  return {
    box,
    reps: (prev?.reps ?? 0) + 1,
    wrong: (prev?.wrong ?? 0) + (ok ? 0 : 1),
    due: nowMs + days * 86_400_000,
  };
}
