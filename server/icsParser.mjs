const SUBJECT_MATCHERS = [
  { slug: "fizyka", pattern: /fizyk/i },
  { slug: "matematyka", pattern: /matematyk/i },
  { slug: "geometria-wykreslna", pattern: /geometri/i },
  { slug: "podstawy-budownictwa", pattern: /budownictw/i },
  { slug: "podstawy-systemow-transportowych", pattern: /system[oó]w transportowych/i },
  { slug: "srodki-transportu", pattern: /[śs]rodki transportu/i },
  { slug: "nauka-o-materialach", pattern: /nauk[ai] o materia/i },
  { slug: "podstawy-logistyki", pattern: /logistyk/i },
];

export function unfoldIcs(raw) {
  return raw.replace(/\r?\n[ \t]/g, "");
}

const TITLE_CHAIN = "(?:(?:prof|dr|dra|hab|inż|arch|mgr|doc)\\.?\\s+)+";
const NAME_CHAIN =
  "[A-ZĄĆĘŁŃÓŚŹŻ][a-ząćęłńóśźż]+(?:-[A-ZĄĆĘŁŃÓŚŹŻ][a-ząćęłńóśźż]+)?(?:\\s+[A-ZĄĆĘŁŃÓŚŹŻ][a-ząćęłńóśźż]+(?:-[A-ZĄĆĘŁŃÓŚŹŻ][a-ząćęłńóśźż]+)?){1,2}(?:,\\s*prof\\.(?:\\s*(?:PG|ucz\\.))?)?";
const PAREN_LECTURER_RE = new RegExp(`\\s*\\(\\s*(?:Prowadząc[yae]\\s*:\\s*)?${TITLE_CHAIN}${NAME_CHAIN}\\s*\\.?\\s*\\)`, "g");
const DASH_LECTURER_RE = new RegExp(`\\s*[-\\u2013\\u2014]\\s*(?:Prowadząc[yae]\\s*:\\s*)?${TITLE_CHAIN}${NAME_CHAIN}\\.?`, "g");
const LABEL_LECTURER_RE = new RegExp(`\\s*Prowadząc[yae]\\s*:\\s*${TITLE_CHAIN}${NAME_CHAIN}\\.?`, "g");
const BARE_LECTURER_RE = new RegExp(`${TITLE_CHAIN}${NAME_CHAIN}\\.?`, "g");

export function sanitizeRadarText(text) {
  if (!text) return "";
  return text
    .replace(PAREN_LECTURER_RE, "")
    .replace(DASH_LECTURER_RE, "")
    .replace(LABEL_LECTURER_RE, "")
    .replace(BARE_LECTURER_RE, "")
    .replace(/[ \t]+\./g, ".")
    .replace(/\.{2,}/g, ".")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/^[ \t]*[-\u2013\u2014,][ \t]*/gm, "")
    .replace(/[ \t]*[-\u2013\u2014,][ \t]*$/gm, "")
    .trim();
}

export function unescapeIcsText(value) {
  return value
    .replace(/\\n/gi, "\n")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\")
    .trim();
}

export function classifyBadge(summary) {
  if (/poprawk/i.test(summary)) return "POPRAWKA";
  if (/egzamin/i.test(summary)) return "EGZAMIN";
  if (/kolokwium/i.test(summary)) return "KOLOKWIUM";
  if (/zaliczeni|test/i.test(summary)) return "ZALICZENIE";
  return "INFO";
}

function matchSubjectSlug(text) {
  for (const m of SUBJECT_MATCHERS) {
    if (m.pattern.test(text)) return m.slug;
  }
  return undefined;
}

function parseWarsawOffset(dateStr) {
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
  return `${hours >= 0 ? "+" : "-"}${String(Math.abs(hours)).padStart(2, "0")}:00`;
}

function parseIcsDate(params, rawValue) {
  const val = rawValue.trim();
  if (/VALUE=DATE\b/i.test(params) || /^\d{8}$/.test(val)) {
    if (!/^\d{8}$/.test(val)) return null;
    return { iso: `${val.slice(0, 4)}-${val.slice(4, 6)}-${val.slice(6, 8)}`, allDay: true };
  }
  const dt = val.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/);
  if (!dt) return null;
  const [, yy, mo, dd, hh, mm, ss, z] = dt;
  if (z === "Z") return { iso: `${yy}-${mo}-${dd}T${hh}:${mm}:${ss}Z`, allDay: false };
  return { iso: `${yy}-${mo}-${dd}T${hh}:${mm}:${ss}${parseWarsawOffset(`${yy}${mo}${dd}`)}`, allDay: false };
}

function readProp(block, propName) {
  const match = block.match(new RegExp(`^${propName}(;[^:]*)?:(.*)$`, "m"));
  return match ? { params: match[1] ?? "", value: match[2] ?? "" } : null;
}

export function parseIcsCalendar(rawIcs, options = {}) {
  const unfolded = unfoldIcs(rawIcs);
  if (!unfolded.includes("BEGIN:VCALENDAR")) {
    throw new Error("Invalid ICS feed: missing BEGIN:VCALENDAR");
  }
  const calNameProp = readProp(unfolded, "X-WR-CALNAME");
  const calendarName = calNameProp ? unescapeIcsText(calNameProp.value) : "Ważne terminy";
  const blocks = unfolded.split("BEGIN:VEVENT").slice(1);
  if (blocks.length === 0) throw new Error("Invalid ICS feed: no VEVENT entries");

  const events = [];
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
    const rawSummary = unescapeIcsText(summaryProp.value);
    const rawDescription = descProp ? unescapeIcsText(descProp.value) : "";
    const summary = sanitizeRadarText(rawSummary);
    const description = sanitizeRadarText(rawDescription);
    const location = locationProp ? unescapeIcsText(locationProp.value) : "";
    events.push({
      uid: uidProp.value.trim(),
      summary,
      startIso: parsedStart.iso,
      ...(parsedEnd ? { endIso: parsedEnd.iso } : {}),
      allDay: parsedStart.allDay,
      location,
      description,
      badge: classifyBadge(summary),
      subjectSlug: matchSubjectSlug(`${rawSummary}\n${rawDescription}`),
    });
  }

  if (events.length === 0) throw new Error("Invalid ICS feed: zero valid VEVENT entries");
  events.sort((a, b) => a.startIso.localeCompare(b.startIso) || a.summary.localeCompare(b.summary));

  return {
    fetchedAt: options.fetchedAt ?? new Date().toISOString(),
    source: options.source ?? "public-ics",
    calendarName,
    events,
  };
}
