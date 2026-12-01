const DAY = 24 * 60 * 60 * 1000;

export function parseISO(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function toISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function startOfToday(now = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

/** The Friday of week `week` (week 1 starts on the semester start date). */
export function weekEndDate(semesterStart: string, week: number): Date {
  const start = parseISO(semesterStart);
  return new Date(start.getTime() + ((week - 1) * 7 + 4) * DAY);
}

/** Week number that `date` falls in, counted from the semester start (can be <1). */
export function weekOf(semesterStart: string, date = new Date()): number {
  const diff = startOfToday(date).getTime() - parseISO(semesterStart).getTime();
  return Math.floor(diff / (7 * DAY)) + 1;
}

export function daysUntil(date: Date, now = new Date()): number {
  return Math.round((startOfToday(date).getTime() - startOfToday(now).getTime()) / DAY);
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY);
}

export interface Due {
  date: Date;
  estimated: boolean;
}

/**
 * When is a graded item due? Real date if we have one, otherwise an estimate:
 * from its syllabus week, or a typical slot (midterm mid-term, final after the last week).
 * Returns null for things like undated homework, where guessing would mislead.
 */
export function dueOf(
  item: { date: string | null; week: number | null; type: string },
  semesterStart: string,
  totalWeeks: number,
): Due | null {
  if (item.date) return { date: parseISO(item.date), estimated: false };
  if (item.week) return { date: weekEndDate(semesterStart, item.week), estimated: true };
  if (item.type === "midterm") return { date: weekEndDate(semesterStart, Math.ceil(totalWeeks / 2) + 1), estimated: true };
  if (item.type === "final") return { date: weekEndDate(semesterStart, totalWeeks + 2), estimated: true };
  return null;
}

export function formatDue(due: Due | null, now = new Date()): string {
  if (!due) return "no date yet";
  const d = daysUntil(due.date, now);
  const nice = due.date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const rel = d < 0 ? `${-d}d ago` : d === 0 ? "today" : d === 1 ? "tomorrow" : `in ${d}d`;
  return `${due.estimated ? "≈ " : ""}${nice} (${rel})`;
}
