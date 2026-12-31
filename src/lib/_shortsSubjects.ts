import type { ShortItem } from "../schemas/content.js";
import type { RadarEvent } from "../schemas/radar.js";
import type { ShortsLocalState } from "./shortsFeedEngine.js";

export const SHORT_SUBJECT_LABELS: Record<string, string> = {
  "podstawy-logistyki": "Logistyka",
  "geometria-wykreslna": "Geometria",
  matematyka: "Matematyka",
  fizyka: "Fizyka",
  "nauka-o-materialach": "Materiały",
  "podstawy-systemow-transportowych": "Systemy",
  "podstawy-budownictwa": "Budownictwo",
  "srodki-transportu": "Środki",
};

export interface ShortSubjectSummary {
  slug: string;
  label: string;
  total: number;
  nextExamMs: number | null;
}

export interface ShortsProgressCounts {
  totalWatched: number;
  totalCount: number;
  bySubject: Record<string, { watched: number; total: number }>;
}

export function buildOrderedShortSubjects(
  shorts: ShortItem[],
  radarEvents: RadarEvent[],
  nowMs = Date.now(),
): ShortSubjectSummary[] {
  const bySlug = new Map<string, { label: string; total: number }>();
  for (const s of shorts) {
    const cur = bySlug.get(s.subjectSlug);
    if (cur) {
      cur.total += 1;
    } else {
      bySlug.set(s.subjectSlug, {
        label: SHORT_SUBJECT_LABELS[s.subjectSlug] || s.subjectTitle,
        total: 1,
      });
    }
  }

  const nextExamBySlug = new Map<string, number>();
  const cutoffMs = nowMs - 6 * 3600_000;
  for (const ev of radarEvents) {
    if (!ev.subjectSlug || ev.badge === "INFO") continue;
    const iso = ev.allDay ? `${ev.startIso}T23:59:59+01:00` : ev.startIso;
    const ts = new Date(iso).getTime();
    if (Number.isNaN(ts) || ts < cutoffMs) continue;
    const prev = nextExamBySlug.get(ev.subjectSlug);
    if (prev === undefined || ts < prev) {
      nextExamBySlug.set(ev.subjectSlug, ts);
    }
  }

  const list: ShortSubjectSummary[] = [];
  for (const [slug, info] of bySlug.entries()) {
    list.push({
      slug,
      label: info.label,
      total: info.total,
      nextExamMs: nextExamBySlug.get(slug) ?? null,
    });
  }

  list.sort((a, b) => {
    const aHas = a.nextExamMs !== null;
    const bHas = b.nextExamMs !== null;
    if (aHas && bHas && a.nextExamMs !== b.nextExamMs) return a.nextExamMs! - b.nextExamMs!;
    if (aHas !== bHas) return aHas ? -1 : 1;
    if (a.total !== b.total) return b.total - a.total;
    return a.label.localeCompare(b.label, "pl");
  });

  return list;
}

export function countWatchedBySubject(
  shorts: ShortItem[],
  localState: ShortsLocalState,
): ShortsProgressCounts {
  const bySubject: Record<string, { watched: number; total: number }> = {};
  let totalWatched = 0;
  for (const s of shorts) {
    const bucket = (bySubject[s.subjectSlug] ||= { watched: 0, total: 0 });
    bucket.total += 1;
    if ((localState.byId[s.id]?.watchedPct ?? 0) >= 82) {
      bucket.watched += 1;
      totalWatched += 1;
    }
  }
  return { totalWatched, totalCount: shorts.length, bySubject };
}
