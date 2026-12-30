import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createRadarCache } from "./radarCache.mjs";

const tmpDirs: string[] = [];
afterEach(() => {
  for (const d of tmpDirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

const VALID_ICS = [
  "BEGIN:VCALENDAR",
  "VERSION:2.0",
  "X-WR-CALNAME:Test",
  "BEGIN:VEVENT",
  "UID:1@test",
  "DTSTART:20270205T080000Z",
  "SUMMARY:[EGZAMIN I] Fizyka",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

describe("radarCache", () => {
  it("loads seed and preserves last-good snapshot on HTTP 500 or malformed body", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tp-rc-"));
    tmpDirs.push(dir);
    const seedPath = path.join(dir, "radar-seed.json");
    fs.writeFileSync(
      seedPath,
      JSON.stringify({
        fetchedAt: "2026-12-30T10:00:00Z",
        source: "seed",
        calendarName: "Seed",
        events: [
          {
            uid: "seed-1",
            summary: "Kolokwium",
            startIso: "2027-01-25T11:50:00Z",
            allDay: false,
            location: "GG",
            description: "",
            badge: "KOLOKWIUM",
          },
        ],
      }),
    );

    let mode = "ok";
    const fakeFetch = async () => {
      if (mode === "ok") return new Response(VALID_ICS, { status: 200 });
      if (mode === "500") return new Response("err", { status: 500 });
      return new Response("<html>broken</html>", { status: 200 });
    };

    const cache = createRadarCache({ seedPath, icsUrl: "https://example.test/cal.ics", fetchImpl: fakeFetch });
    expect(cache.getSnapshot().events).toHaveLength(1);
    expect(cache.getSnapshot().source).toBe("seed");

    const okRes = await cache.refresh();
    expect(okRes).toEqual({ ok: true, events: 1 });
    expect(cache.getSnapshot().events[0].uid).toBe("1@test");
    expect(cache.getStatus().degraded).toBe(false);

    mode = "500";
    const fail500 = await cache.refresh();
    expect(fail500.ok).toBe(false);
    expect(cache.getSnapshot().events[0].uid).toBe("1@test");
    expect(cache.getStatus().degraded).toBe(true);

    mode = "bad";
    const failBad = await cache.refresh();
    expect(failBad.ok).toBe(false);
    expect(cache.getSnapshot().events[0].uid).toBe("1@test");
    expect(cache.getStatus().degraded).toBe(true);
  });
});
