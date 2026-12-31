import { describe, expect, it } from "vitest";
import type { ShortItem } from "../schemas/content.js";
import type { RadarEvent } from "../schemas/radar.js";
import { buildOrderedShortSubjects, countWatchedBySubject } from "./_shortsSubjects.js";
import { emptyLocalState } from "./shortsFeedEngine.js";

function mkShort(id: string, subjectSlug: string, subjectTitle: string): ShortItem {
  return {
    id,
    num: 1,
    subjectSlug,
    subjectTitle,
    title: id,
    summary: "s",
    durationSec: 25,
    videoPath: `/media/shorts/s1/${id}.mp4`,
    posterPath: `/media/shorts/s1/${id}.webp`,
    publishedAt: "2026-12-31",
  };
}

function mkEvent(subjectSlug: string, startIso: string, badge: RadarEvent["badge"] = "ZALICZENIE"): RadarEvent {
  return {
    uid: `${subjectSlug}-${startIso}`,
    summary: `${subjectSlug} ${badge}`,
    startIso,
    allDay: false,
    badge,
    subjectSlug,
    description: "",
    location: "",
  };
}

describe("dynamic shorts subjects and progress", () => {
  it("derives subjects strictly from shorts list and orders by nearest exam date", () => {
    const shorts = [
      mkShort("s1", "podstawy-logistyki", "Podstawy logistyki"),
      mkShort("s2", "geometria-wykreslna", "Geometria wykreślna"),
      mkShort("s3", "matematyka", "Matematyka"),
      mkShort("s4", "nowy-przedmiot", "Nowy przedmiot"),
    ];
    const events = [
      mkEvent("podstawy-logistyki", "2027-01-12T13:00:00+01:00"),
      mkEvent("geometria-wykreslna", "2027-01-25T12:50:00+01:00"),
      mkEvent("matematyka", "2027-02-02T09:00:00+01:00", "EGZAMIN"),
      mkEvent("nowy-przedmiot", "2027-01-05T10:00:00+01:00", "INFO"),
    ];

    const beforeLog = buildOrderedShortSubjects(shorts, events, Date.parse("2027-01-01T12:00:00+01:00"));
    expect(beforeLog.map((x) => x.slug)).toEqual([
      "podstawy-logistyki",
      "geometria-wykreslna",
      "matematyka",
      "nowy-przedmiot",
    ]);

    const afterLog = buildOrderedShortSubjects(shorts, events, Date.parse("2027-01-13T12:00:00+01:00"));
    expect(afterLog.map((x) => x.slug)).toEqual([
      "geometria-wykreslna",
      "matematyka",
      "podstawy-logistyki",
      "nowy-przedmiot",
    ]);
  });

  it("counts watched shorts per subject using >= 82% threshold", () => {
    const shorts = [
      mkShort("a1", "podstawy-logistyki", "Podstawy logistyki"),
      mkShort("a2", "podstawy-logistyki", "Podstawy logistyki"),
      mkShort("b1", "fizyka", "Fizyka"),
    ];
    const st = emptyLocalState();
    st.byId = {
      a1: { watchedPct: 100, lastWatchedAt: 1, rewatches: 0, confused: false },
      a2: { watchedPct: 81, lastWatchedAt: 2, rewatches: 0, confused: false },
      b1: { watchedPct: 82, lastWatchedAt: 3, rewatches: 0, confused: false },
    };
    expect(countWatchedBySubject(shorts, st)).toEqual({
      totalWatched: 2,
      totalCount: 3,
      bySubject: {
        "podstawy-logistyki": { watched: 1, total: 2 },
        fizyka: { watched: 1, total: 1 },
      },
    });
  });
});
