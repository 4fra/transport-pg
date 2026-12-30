import { describe, expect, it } from "vitest";
import {
  clampSeekTime,
  formatTimeMMSS,
  isTrackDone,
  parseSavedRate,
} from "./audioPlayerHelpers.js";

describe("audioPlayerHelpers", () => {
  it("clamps seek time safely within bounds and handles unknown duration", () => {
    expect(clampSeekTime(10, -15, 120)).toBe(0);
    expect(clampSeekTime(115, 15, 120)).toBe(120);
    expect(clampSeekTime(40, 15, 120)).toBe(55);
    expect(clampSeekTime(20, 15, Number.NaN)).toBe(35);
    expect(clampSeekTime(5, -15, 0)).toBe(0);
    expect(clampSeekTime(Number.NaN, 15, 100)).toBe(15);
  });

  it("marks track done at >= 90% only when duration is valid", () => {
    expect(isTrackDone(89, 100)).toBe(false);
    expect(isTrackDone(90, 100)).toBe(true);
    expect(isTrackDone(100, 100)).toBe(true);
    expect(isTrackDone(50, 0)).toBe(false);
    expect(isTrackDone(50, Number.NaN)).toBe(false);
  });

  it("formats seconds as M:SS safely", () => {
    expect(formatTimeMMSS(0)).toBe("0:00");
    expect(formatTimeMMSS(65)).toBe("1:05");
    expect(formatTimeMMSS(612.9)).toBe("10:12");
    expect(formatTimeMMSS(-5)).toBe("0:00");
    expect(formatTimeMMSS(Number.NaN)).toBe("0:00");
  });

  it("parses only allowed playback rates", () => {
    expect(parseSavedRate("1")).toBe(1);
    expect(parseSavedRate("1.25")).toBe(1.25);
    expect(parseSavedRate("1.5")).toBe(1.5);
    expect(parseSavedRate("2")).toBe(2);
    expect(parseSavedRate("3")).toBe(1);
    expect(parseSavedRate("bad")).toBe(1);
    expect(parseSavedRate(null)).toBe(1);
  });
});
