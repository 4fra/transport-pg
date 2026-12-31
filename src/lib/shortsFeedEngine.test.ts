import { describe, expect, it } from "vitest";
import type { ShortItem } from "../schemas/content.js";
import type { RadarEvent } from "../schemas/radar.js";
import {
  DAILY_GOAL,
  buildFeed,
  emptyLocalState,
  recordWatchSignal,
  updateDailyStreak,
} from "./shortsFeedEngine.js";

function mkShort(num: number, subjectSlug: string): ShortItem {
  return {
    id: `ep${String(num).padStart(2, "0")}_${subjectSlug}`,
    num,
    subjectSlug,
    subjectTitle: subjectSlug,
    title: `Short ${num}`,
    summary: `Summary ${num}`,
    durationSec: 26,
    videoPath: `/media/shorts/s1/ep${num}.mp4`,
    posterPath: `/media/shorts/s1/ep${num}.webp`,
    publishedAt: "2026-12-31",
  };
}

describe("shortsFeedEngine", () => {
  it("prioritizes urgent exam subject from radar", () => {
    const now = Date.parse("2026-12-31T10:00:00Z");
    const shorts = [mkShort(1, "fizyka"), mkShort(2, "geometria-wykreslna"), mkShort(3, "matematyka")];
    const events: RadarEvent[] = [
      {
        uid: "geo-1",
        summary: "Kolokwium geometria",
        description: "",
        location: "",
        startIso: "2027-01-03",
        allDay: true,
        badge: "KOLOKWIUM",
        subjectSlug: "geometria-wykreslna",
      },
    ];
    const feed = buildFeed({
      shorts,
      filterSubject: "all",
      orderMode: "smart",
      onlyUnwatched: false,
      radarEvents: events,
      localState: emptyLocalState(),
      crowdMap: {},
      nowMs: now,
    });
    expect(feed[0]?.short.subjectSlug).toBe("geometria-wykreslna");
    expect(feed[0]?.reasonTag).toBe("PILNE");
  });

  it("caps consecutive same-subject picks to 2 in smart 'all' mode", () => {
    const shorts = [
      mkShort(1, "podstawy-logistyki"),
      mkShort(2, "podstawy-logistyki"),
      mkShort(3, "podstawy-logistyki"),
      mkShort(4, "podstawy-logistyki"),
      mkShort(5, "fizyka"),
      mkShort(6, "matematyka"),
    ];
    const events: RadarEvent[] = [
      {
        uid: "log-1",
        summary: "Zaliczenie logistyka",
        description: "",
        location: "",
        startIso: "2027-01-02",
        allDay: true,
        badge: "ZALICZENIE",
        subjectSlug: "podstawy-logistyki",
      },
    ];
    const feed = buildFeed({
      shorts,
      filterSubject: "all",
      orderMode: "smart",
      onlyUnwatched: false,
      radarEvents: events,
      localState: emptyLocalState(),
      crowdMap: {},
      nowMs: Date.parse("2026-12-31T10:00:00Z"),
    });
    for (let i = 2; i < feed.length; i += 1) {
      const tripleSame =
        feed[i]!.short.subjectSlug === feed[i - 1]!.short.subjectSlug &&
        feed[i - 1]!.short.subjectSlug === feed[i - 2]!.short.subjectSlug;
      expect(tripleSame).toBe(false);
    }
  });

  it("lowers subject affinity on fast skip and resurfaces confused short after gap", () => {
    const s1 = mkShort(1, "fizyka");
    const s2 = mkShort(2, "matematyka");
    let state = emptyLocalState();
    state = recordWatchSignal(state, s1, "fast_skip", 1000);
    expect(state.sessionAffinity.fizyka).toBeLessThan(0);

    state = recordWatchSignal(state, s2, "confused_on", 2000);
    for (let i = 0; i < 4; i += 1) {
      state = recordWatchSignal(state, s1, "complete", 3000 + i);
    }
    const feed = buildFeed({
      shorts: [s1, s2],
      filterSubject: "all",
      orderMode: "smart",
      onlyUnwatched: false,
      radarEvents: [],
      localState: state,
      crowdMap: {},
      nowMs: 10000,
    });
    expect(feed[0]?.short.id).toBe(s2.id);
    expect(feed[0]?.reasonTag).toBe("POWTÓRKA");
  });

  it("tracks daily micro-goal streak across consecutive days", () => {
    let st = null;
    for (let i = 0; i < DAILY_GOAL; i += 1) {
      st = updateDailyStreak(st, "2026-12-30");
    }
    expect(st?.streakDays).toBe(1);
    for (let i = 0; i < DAILY_GOAL; i += 1) {
      st = updateDailyStreak(st, "2026-12-31");
    }
    expect(st?.streakDays).toBe(2);
    expect(st?.todayCount).toBe(DAILY_GOAL);
  });
});
