import { describe, expect, it } from "vitest";
import { sanitizeAnalyticsPayload } from "./analytics.js";

describe("analytics payload sanitizer", () => {
  it("keeps only finite numbers, booleans, and truncated strings", () => {
    const clean = sanitizeAnalyticsPayload({
      subject: "s1/matematyka",
      difficulty: 3,
      ok: true,
      badNum: Number.NaN,
      nested: { secret: "drop" },
      long: "x".repeat(120),
    });
    expect(clean).toEqual({
      subject: "s1/matematyka",
      difficulty: 3,
      ok: true,
      long: "x".repeat(80),
    });
  });

  it("returns undefined for empty or invalid payloads", () => {
    expect(sanitizeAnalyticsPayload(undefined)).toBeUndefined();
    expect(sanitizeAnalyticsPayload({ a: null, b: undefined })).toBeUndefined();
  });
});
