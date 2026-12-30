import fs from "node:fs";
import path from "node:path";
import { parseIcsCalendar } from "../server/icsParser.mjs";

const DEFAULT_ICS_URL =
  "https://calendar.google.com/calendar/ical/9dd2867008ed58c9b35c0ad33af7d092348b888ce8ac50e9921affff1da6186b%40group.calendar.google.com/public/basic.ics";

const url = process.env.RADAR_ICS_URL || DEFAULT_ICS_URL;
const outPath = path.resolve("public/radar-seed.json");

try {
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const raw = await res.text();
  const snapshot = parseIcsCalendar(raw, {
    fetchedAt: new Date().toISOString(),
    source: "build-seed",
  });
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, `${JSON.stringify(snapshot, null, 2)}\n`, "utf8");
  console.log(`Baked ${snapshot.events.length} radar events to ${outPath}`);
} catch (err) {
  if (fs.existsSync(outPath)) {
    console.warn(`WARN: radar refresh failed (${err.message}), keeping existing ${outPath}`);
  } else {
    console.warn(`WARN: radar refresh failed (${err.message}), writing empty fallback seed`);
    const fallback = {
      fetchedAt: new Date().toISOString(),
      source: "empty-fallback",
      calendarName: "Ważne terminy - Transport PG",
      events: [],
    };
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, `${JSON.stringify(fallback, null, 2)}\n`, "utf8");
  }
}
