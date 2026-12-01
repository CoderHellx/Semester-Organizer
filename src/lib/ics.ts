import type { Course, Graded } from "./db";
import { addDays, parseISO } from "./dates";
import { labelFor } from "./priority";

/**
 * Build an .ics calendar file (works with Google Calendar, Apple Calendar, Outlook)
 * with one all-day event per graded item that has a REAL date.
 * Estimated dates are left out on purpose: a guessed exam in your calendar is worse than none.
 */
export function buildIcs(items: { course: Course; graded: Graded[] }[], now = new Date()): { ics: string; count: number } {
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const day = (iso: string) => iso.replace(/-/g, "");
  const events: string[] = [];

  for (const { course, graded } of items) {
    for (const g of graded) {
      if (!g.date) continue;
      const end = addDays(parseISO(g.date), 1);
      const endIso = `${end.getFullYear()}${String(end.getMonth() + 1).padStart(2, "0")}${String(end.getDate()).padStart(2, "0")}`;
      const weight = g.weight != null ? ` (${Math.round(g.weight * 10) / 10}%)` : "";
      events.push(
        [
          "BEGIN:VEVENT",
          `UID:${g.id}@semester-organizer`,
          `DTSTAMP:${stamp}`,
          `DTSTART;VALUE=DATE:${day(g.date)}`,
          `DTEND;VALUE=DATE:${endIso}`,
          fold(`SUMMARY:${escape(`${course.code}: ${g.title}`)}`),
          fold(`DESCRIPTION:${escape(`${labelFor(g.type)}${weight}${course.title ? ` · ${course.title}` : ""}`)}`),
          ...alarms(g, `${course.code}: ${g.title}`),
          "END:VEVENT",
        ].join("\r\n"),
      );
    }
  }

  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Semester Organizer//EN",
    "CALSCALE:GREGORIAN",
    "X-WR-CALNAME:Semester Organizer",
    ...events,
    "END:VCALENDAR",
    "",
  ].join("\r\n");
  return { ics, count: events.length };
}

/**
 * Reminders inside the calendar event. The event is all-day (starts at 00:00), so
 * "-PT15H" = 9:00 the day before. Exams also get one a week before, to start studying.
 * Apple Calendar and Outlook use these; Google Calendar uses its own default notifications instead.
 */
function alarms(g: Graded, text: string): string[] {
  const triggers = ["-PT15H"];
  if (g.type === "midterm" || g.type === "final") triggers.push("-P6DT15H");
  return triggers.flatMap((t) => ["BEGIN:VALARM", "ACTION:DISPLAY", fold(`DESCRIPTION:${escape(text)}`), `TRIGGER:${t}`, "END:VALARM"]);
}

/** Escape text per the iCalendar spec. */
function escape(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** iCalendar lines should be at most 75 characters; longer ones continue on a line starting with a space. */
function fold(line: string): string {
  const parts: string[] = [];
  for (let i = 0; i < line.length; i += 73) parts.push(line.slice(i, i + 73));
  return parts.join("\r\n ");
}
