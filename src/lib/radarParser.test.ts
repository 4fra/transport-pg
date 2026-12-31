import { describe, expect, it } from "vitest";
import { parseIcsCalendar, sanitizeRadarText } from "./radarParser.js";

const SAMPLE_ICS = [
  "BEGIN:VCALENDAR",
  "PRODID:-//Google Inc//Google Calendar 70.9054//EN",
  "VERSION:2.0",
  "X-WR-CALNAME:Ważne terminy - Transport PG",
  "BEGIN:VEVENT",
  "UID:ev-1@google.com",
  "DTSTART:20270205T080000Z",
  "DTEND:20270205T100000Z",
  "LOCATION:Audytorium 1 CEI",
  "STATUS:CONFIRMED",
  "DESCRIPTION:Egzamin z Fizyki\\, zakres: kinematyka",
  "  oraz dynamika.",
  "SUMMARY:[EGZAMIN I] Fizyka",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:ev-2@google.com",
  "DTSTART;VALUE=DATE:20270105",
  "STATUS:CONFIRMED",
  "SUMMARY:Plan ze środy",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:ev-3@google.com",
  "DTSTART:20270212T080000Z",
  "STATUS:CONFIRMED",
  "LOCATION:Sala 462\\, GG",
  "SUMMARY:[POPRAWKA] Fizyka",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:ev-4@google.com",
  "DTSTART:20270125T115000Z",
  "STATUS:CONFIRMED",
  "SUMMARY:Kolokwium – Geometria Wykreślna (wykład)",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

describe("radarParser", () => {
  it("parses UTC, all-day VALUE=DATE, folded lines, badges, and subject slugs", () => {
    const snap = parseIcsCalendar(SAMPLE_ICS, { fetchedAt: "2026-12-30T15:00:00Z" });
    expect(snap.calendarName).toBe("Ważne terminy - Transport PG");
    expect(snap.events.map((e) => e.uid)).toEqual([
      "ev-2@google.com",
      "ev-4@google.com",
      "ev-1@google.com",
      "ev-3@google.com",
    ]);

    const allDay = snap.events[0]!;
    expect(allDay.allDay).toBe(true);
    expect(allDay.startIso).toBe("2027-01-05");
    expect(allDay.badge).toBe("INFO");

    const kol = snap.events[1]!;
    expect(kol.badge).toBe("KOLOKWIUM");
    expect(kol.subjectSlug).toBe("geometria-wykreslna");

    const exam = snap.events[2]!;
    expect(exam.badge).toBe("EGZAMIN");
    expect(exam.subjectSlug).toBe("fizyka");
    expect(exam.description).toBe("Egzamin z Fizyki, zakres: kinematyka oraz dynamika.");

    const retake = snap.events[3]!;
    expect(retake.badge).toBe("POPRAWKA");
    expect(retake.location).toBe("Sala 462, GG");
  });

  it("throws on malformed or empty ICS feed", () => {
    expect(() => parseIcsCalendar("<html>error</html>")).toThrow(/VCALENDAR/);
    expect(() => parseIcsCalendar("BEGIN:VCALENDAR\r\nEND:VCALENDAR")).toThrow(/VEVENT/);
  });

  it("strips lecturer names and academic titles while keeping room and exam details", () => {
    expect(sanitizeRadarText("Zaliczenie. Prowadzący: dr hab. Jan Kowalski, prof. PG.")).toBe("Zaliczenie.");
    expect(sanitizeRadarText("Kolokwium (dr inż. arch. Anna Nowak). W godzinie wykładu.")).toBe("Kolokwium. W godzinie wykładu.");
    expect(sanitizeRadarText("Egzamin (dr hab. inż. Piotr Zieliński). Zwolnienie przy ocenie > 4,5.")).toBe("Egzamin. Zwolnienie przy ocenie > 4,5.");
    expect(sanitizeRadarText("Zaliczenie – dr hab. Jan Kowalski, prof. PG.")).toBe("Zaliczenie");
    expect(sanitizeRadarText("Prowadząca: dr hab. Ewa Wiśniewska-Kowalczyk.")).toBe("");
    expect(sanitizeRadarText("Egzamin (dr Jan Nowak). Sala 200 GG potwierdzona przez Dziekanat. Rzędy parzyste.")).toBe(
      "Egzamin. Sala 200 GG potwierdzona przez Dziekanat. Rzędy parzyste.",
    );
  });
});
