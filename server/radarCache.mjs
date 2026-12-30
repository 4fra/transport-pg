import fs from "node:fs";
import { parseIcsCalendar } from "./icsParser.mjs";

export function createRadarCache({ seedPath, icsUrl, refreshMs = 15 * 60_000, timeoutMs = 5000, fetchImpl = fetch }) {
  let snapshot = {
    fetchedAt: new Date(0).toISOString(),
    source: "empty",
    calendarName: "Ważne terminy - Transport PG",
    events: [],
  };
  let lastError = null;
  let timer = null;

  if (seedPath && fs.existsSync(seedPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(seedPath, "utf8"));
      if (parsed && Array.isArray(parsed.events)) {
        snapshot = parsed;
      }
    } catch (err) {
      lastError = `seed load failed: ${err.message}`;
    }
  }

  async function refresh() {
    if (!icsUrl) return { ok: false, error: "RADAR_ICS_URL not configured" };
    try {
      const res = await fetchImpl(icsUrl, { signal: AbortSignal.timeout(timeoutMs) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const raw = await res.text();
      const next = parseIcsCalendar(raw, {
        fetchedAt: new Date().toISOString(),
        source: "live-ics",
      });
      snapshot = next;
      lastError = null;
      return { ok: true, events: next.events.length };
    } catch (err) {
      lastError = err.message;
      return { ok: false, error: err.message };
    }
  }

  function start() {
    if (timer) return;
    void refresh();
    timer = setInterval(() => { void refresh(); }, refreshMs);
    timer.unref?.();
  }

  function stop() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  function getSnapshot() {
    return snapshot;
  }

  function getStatus() {
    return {
      events: snapshot.events.length,
      updatedAt: snapshot.fetchedAt,
      source: snapshot.source,
      degraded: Boolean(lastError),
      lastError,
    };
  }

  return { refresh, start, stop, getSnapshot, getStatus };
}
