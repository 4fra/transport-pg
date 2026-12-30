import fs from "node:fs";
import path from "node:path";
import { radarSnapshotSchema, type RadarSnapshot } from "../schemas/radar.js";

export const GCAL_SUBSCRIBE_URL =
  "https://calendar.google.com/calendar/u/0?cid=OWRkMjg2NzAwOGVkNThjOWIzNWMwYWQzM2FmN2QwOTIzNDhiODg4Y2U4YWM1MGU5OTIxYWZmZmYxZGE2MTg2YkBncm91cC5jYWxlbmRhci5nb29nbGUuY29t";

export function loadRadarSeed(): RadarSnapshot {
  const seedPath = path.resolve(process.cwd(), "public/radar-seed.json");
  if (!fs.existsSync(seedPath)) {
    return {
      fetchedAt: new Date().toISOString(),
      source: "empty",
      calendarName: "Ważne terminy - Transport PG",
      events: [],
    };
  }
  return radarSnapshotSchema.parse(JSON.parse(fs.readFileSync(seedPath, "utf8")));
}
