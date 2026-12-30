import type { RadarBadge, RadarEvent, RadarSnapshot } from "../schemas/radar.js";

const SUBJECT_MATCHERS: ReadonlyArray<{ slug: string; pattern: RegExp }> = [
  { slug: "fizyka", pattern: /fizyk/i },
  { slug: "matematyka", pattern: /matematyk/i },
  { slug: "geometria-wykreslna", pattern: /geometri/i },
  { slug: "podstawy-budownictwa", pattern: /budownictw/i },
  { slug: "podstawy-systemow-transportowych", pattern: /system[oó]w transportowych/i },
  { slug: "srodki-transportu", pattern: /[śs]rodki transportu/i },
  { slug: "nauka-o-materialach", pattern: /nauk[ai] o materia/i },
  { slug: "podstawy-logistyki", pattern: /logistyk/i },
];

export function unfoldIcs(raw: string): string {
  return raw.replace(/\r?\n[ \t]/g, "");
}

export function unescapeIcsText(value: string): string {
  return value
    .replace(/\\n/gi, "\n")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\")
    .trim();
}

export function classifyBadge(summary: string): RadarBadge {
  if (/poprawk/i.test(summary)) return "POPRAWKA";
  if (/egzamin/i.test(summary)) return "EGZAMIN";
  if (/kolokwium/i.test(summary)) return "KOLOKWIUM";
  if (/zaliczeni|test/i.test(summary)) return "ZALICZENIE";
  return "INFO";
}

export function matchSubjectSlug(text: string): string | undefined {
  for (const matcher of SUBJECT_MATCHERS) {
    if (matcher.pattern.test(text)) return matcher.slug;
  }
  return undefined;
}

function parseWarsawOffset(dateStr: string): string {
  // Deterministic Europe/Warsaw CET (+01:00) / CEST (+02:00) check using Intl.
  const y = Number(dateStr.slice(0, 4));
  const m = Number(dateStr.slice(4, 6));
  const d = Number(dateStr.slice(6, 8));
  const probe = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Warsaw",
    timeZoneName: "shortOffset",
  }).formatToParts(probe);
  const tz = parts.find((p) => p.type === "timeZoneName")?.value ?? "GMT+1";
  const match = tz.match(/GMT([+-]\d{1,2})/);
  if (!match || !match[1]) return "+01:00";
  const hours = Number(match[1]);
  const sign = hours >= 0 ? "+" : "-";
  return `${sign}${String(Math.abs(hours)).padStart(2, "0")}:00`;
}

function parseIcsDate(params: string, rawValue: string): { iso: string; allDay: boolean } | null {
  const val = rawValue.trim();
  if (/VALUE=DATE\b/i.test(params) || /^\d{8}$/.test(val)) {
    if (!/^\d{8}$/.test(val)) return null;
    const iso = `${val.slice(0, 4)}-${val.slice(4, 6)}-${val.slice(6, 8)}`;
    return { iso, allDay: true };
  }
  const dt = val.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/);
  if (!dt) return null;
  const [, yy, mo, dd, hh, mm, ss, z] = dt;
  if (z === "Z") {
    return { iso: `${yy}-${mo}-${dd}T${hh}:${mm}:${ss}Z`, allDay: false };
  }
  const offset = parseWarsawOffset(`${yy}${mo}${dd}`);
  return { iso: `${yy}-${mo}-${dd}T${hh}:${mm}:${ss}${offset}`, allDay: false };
}

function readProp(block: string, propName: string): { params: string; value: string } | null {
  const re = new RegExp(`^${propName}(;[^:]*)?:(.*)$`, "m");
  const match = block.match(re);
  if (!match) return null;
  return { params: match[1] ?? "", value: match[2] ?? "" };
}

export function parseIcsCalendar(
  rawIcs: string,
  options: { fetchedAt?: string; source?: string } = {},
): RadarSnapshot {
  const unfolded = unfoldIcs(rawIcs);
  if (!unfolded.includes("BEGIN:VCALENDAR")) {
    throw new Error("Invalid ICS feed: missing BEGIN:VCALENDAR");
  }

  const calNameProp = readProp(unfolded, "X-WR-CALNAME");
  const calendarName = calNameProp ? unescapeIcsText(calNameProp.value) : "Ważne terminy";
  const blocks = unfolded.split("BEGIN:VEVENT").slice(1);
  if (blocks.length === 0) {
    throw new Error("Invalid ICS feed: no VEVENT entries found");
  }

  const events: RadarEvent[] = [];
  for (const rawBlock of blocks) {
    const endIdx = rawBlock.indexOf("END:VEVENT");
    const block = endIdx >= 0 ? rawBlock.slice(0, endIdx) : rawBlock;
    const statusProp = readProp(block, "STATUS");
    if (statusProp && /CANCELLED/i.test(statusProp.value)) continue;

    const uidProp = readProp(block, "UID");
    const summaryProp = readProp(block, "SUMMARY");
    const dtStartProp = readProp(block, "DTSTART");
    if (!uidProp || !summaryProp || !dtStartProp) continue;

    const parsedStart = parseIcsDate(dtStartProp.params, dtStartProp.value);
    if (!parsedStart) continue;

    const dtEndProp = readProp(block, "DTEND");
    const parsedEnd = dtEndProp ? parseIcsDate(dtEndProp.params, dtEndProp.value) : null;
    const locationProp = readProp(block, "LOCATION");
    const descProp = readProp(block, "DESCRIPTION");

    const summary = unescapeIcsText(summaryProp.value);
    const description = descProp ? unescapeIcsText(descProp.value) : "";
    const location = locationProp ? unescapeIcsText(locationProp.value) : "";

    events.push({
      uid: uidProp.value.trim(),
      summary,
      startIso: parsedStart.iso,
      endIso: parsedEnd?.iso,
      allDay: parsedStart.allDay,
      location,
      description,
      badge: classifyBadge(summary),
      subjectSlug: matchSubjectSlug(`${summary}\n${description}`),
    });
  }

  if (events.length === 0) {
    throw new Error("Invalid ICS feed: zero valid non-cancelled VEVENT entries");
  }

  events.sort((a, b) => a.startIso.localeCompare(b.startIso) || a.summary.localeCompare(b.summary));

  return {
    fetchedAt: options.fetchedAt ?? new Date().toISOString(),
    source: options.source ?? "public-ics",
    calendarName,
    events,
  };
}
