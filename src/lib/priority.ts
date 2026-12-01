import type { Action, Course, Graded, Topic } from "./db";
import { daysUntil, dueOf, weekEndDate, type Due } from "./dates";

/**
 * Decides what goes in the "Now" view. No timetable: we only rank things.
 *
 * Score = urgency × importance, plus small nudges:
 *  - urgency:    sooner deadline → higher (an exam pulls up the topics it covers)
 *  - importance: grade weight of the thing it leads to (30% final > 2% quiz)
 *  - behind:     topic whose week already passed gets a boost; topics not taught yet are pushed down
 *  - order:      earlier topics first, earlier actions inside a topic first
 *  - skipped:    "stuck / skip" hides the item for a day, then it returns with a small penalty
 */

export type NowItem =
  | { kind: "action"; id: string; course: Course; title: string; context: string; size: Topic["size"]; due: Due | null; score: number; skipped: boolean; action: Action; topic: Topic }
  | { kind: "graded"; id: string; course: Course; title: string; context: string; size: Graded["size"]; due: Due | null; score: number; skipped: boolean; graded: Graded };

export interface CourseData {
  course: Course;
  topics: Topic[];
  actions: Action[];
  graded: Graded[];
}

/** Item types that are things you *do* (shown in Now). Exams are deadlines that pull topics up, not tasks. */
export const DOABLE: Graded["type"][] = ["homework", "project", "presentation", "other"];

const NO_DATE_DAYS = 30; // treat "no date yet" as a month away

export function totalWeeks(topics: Topic[]): number {
  const w = Math.max(0, ...topics.map((t) => t.weekEnd ?? t.weekStart ?? 0));
  return w > 0 ? w : 14;
}

function urgency(days: number): number {
  // 0 days → 100, 7 days → 50, 30 days → ~19, overdue still high
  return 100 * (7 / (Math.max(days, 0) + 7));
}

export function rankCourse(data: CourseData, semesterStart: string, now = new Date()): NowItem[] {
  const { course, topics, actions, graded } = data;
  const weeks = totalWeeks(topics);
  const items: NowItem[] = [];
  const nowMs = now.getTime();

  // For each topic, find the soonest not-done exam/quiz that covers it.
  const examsFor = new Map<string, { due: Due | null; weight: number }>();
  const exams = graded.filter((g) => !g.done && !DOABLE.includes(g.type) && g.type !== "participation");
  for (const t of topics) {
    let best: { due: Due | null; weight: number } | null = null;
    for (const e of exams) {
      if (!e.covers.includes(t.id)) continue;
      const due = dueOf(e, semesterStart, weeks);
      const days = due ? daysUntil(due.date, now) : NO_DATE_DAYS;
      if (days < -1) continue; // exam already happened
      const bestDays = best?.due ? daysUntil(best.due.date, now) : NO_DATE_DAYS;
      if (!best || days < bestDays) best = { due, weight: e.weight ?? 20 };
    }
    if (best) examsFor.set(t.id, best);
  }

  for (const topic of topics) {
    if (topic.done) continue;
    const topicActions = actions.filter((a) => a.topicId === topic.id && !a.done).sort((a, b) => a.idx - b.idx);
    const exam = examsFor.get(topic.id);
    const days = exam?.due ? daysUntil(exam.due.date, now) : NO_DATE_DAYS;
    let base = urgency(days) * (1 + (exam?.weight ?? 10) / 50);

    if (topic.weekStart) {
      const taughtBy = weekEndDate(semesterStart, topic.weekEnd ?? topic.weekStart);
      const d = daysUntil(taughtBy, now);
      if (d < 0) base += 15; // already taught, you're behind on it
      else if (d > 7) base -= 25 + d / 2; // not taught yet
    }
    base -= topic.idx * 0.5;

    topicActions.forEach((action, i) => {
      const skipped = action.skipUntil !== null && action.skipUntil > nowMs;
      const score = base - i * 2 - action.skipCount * 5 - (skipped ? 1000 : 0);
      items.push({
        kind: "action",
        id: action.id,
        course,
        title: action.title,
        context: topic.title,
        size: topic.size,
        due: exam?.due ?? null,
        score,
        skipped,
        action,
        topic,
      });
    });
  }

  for (const g of graded) {
    if (g.done || !DOABLE.includes(g.type)) continue;
    const due = dueOf(g, semesterStart, weeks);
    const days = due ? daysUntil(due.date, now) : NO_DATE_DAYS + 10; // undated homework: low until you add a date
    const skipped = g.skipUntil !== null && g.skipUntil > nowMs;
    const score =
      urgency(days) * (1 + (g.weight ?? 5) / 50) + (due && !due.estimated ? 10 : 0) - g.idx * 0.1 - g.skipCount * 5 - (skipped ? 1000 : 0);
    items.push({ kind: "graded", id: g.id, course, title: g.title, context: labelFor(g.type), size: g.size, due, score, skipped, graded: g });
  }
  return items;
}

export function rankAll(all: CourseData[], semesterStart: string, now = new Date()): NowItem[] {
  return all.flatMap((c) => rankCourse(c, semesterStart, now)).sort((a, b) => b.score - a.score);
}

export function labelFor(type: Graded["type"]): string {
  return {
    homework: "Homework",
    project: "Project",
    quiz: "Quiz",
    midterm: "Midterm",
    final: "Final",
    presentation: "Presentation",
    participation: "Participation",
    other: "Graded work",
  }[type];
}

/** A topic counts as done if ticked as a whole or all its actions are done. */
export function topicDone(topic: Topic, actions: Action[]): boolean {
  if (topic.done) return true;
  const mine = actions.filter((a) => a.topicId === topic.id);
  return mine.length > 0 && mine.every((a) => a.done);
}

/** Course progress: topics (by size) and doable graded work count together. */
export function courseProgress(data: CourseData): { done: number; total: number; pct: number } {
  const w = { small: 1, medium: 2, big: 3 } as const;
  let done = 0;
  let total = 0;
  for (const t of data.topics) {
    total += w[t.size];
    if (topicDone(t, data.actions)) done += w[t.size];
    else if (!t.done) {
      const mine = data.actions.filter((a) => a.topicId === t.id);
      if (mine.length) done += (w[t.size] * mine.filter((a) => a.done).length) / mine.length;
    }
  }
  for (const g of data.graded) {
    if (!DOABLE.includes(g.type)) continue;
    total += w[g.size];
    if (g.done) done += w[g.size];
  }
  return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
}

// ---------- catch-up mode ----------

export interface ExamAlert {
  exam: Graded;
  data: CourseData;
  due: Due;
  days: number;
  ready: number;
  total: number;
}

const ALERT_DAYS = 14;

/** Exams in the next 2 weeks whose topics aren't all done yet, soonest first. */
export function examAlerts(all: CourseData[], semesterStart: string, now = new Date()): ExamAlert[] {
  const out: ExamAlert[] = [];
  for (const data of all) {
    const weeks = totalWeeks(data.topics);
    for (const exam of data.graded) {
      if (exam.done || DOABLE.includes(exam.type) || exam.type === "participation" || !exam.covers.length) continue;
      const due = dueOf(exam, semesterStart, weeks);
      if (!due) continue;
      const days = daysUntil(due.date, now);
      if (days < 0 || days > ALERT_DAYS) continue;
      const r = examReadiness(exam, data);
      if (r.done < r.total) out.push({ exam, data, due, days, ready: r.done, total: r.total });
    }
  }
  return out.sort((a, b) => a.days - b.days);
}

/**
 * Catch-up order for one exam: go *wide* before going deep.
 * First step of every unfinished topic, then the second step of every topic, and so on,
 * so that even if time runs out you've touched every topic the exam covers.
 */
export function catchUpItems(alert: ExamAlert, now = new Date()): NowItem[] {
  const { data, exam, due } = alert;
  const nowMs = now.getTime();
  const items: NowItem[] = [];
  const topics = data.topics.filter((t) => exam.covers.includes(t.id) && !topicDone(t, data.actions));
  for (const topic of topics) {
    const mine = data.actions.filter((a) => a.topicId === topic.id).sort((a, b) => a.idx - b.idx);
    // "round" = the step's position in its topic, counting steps already done,
    // so a topic you've already started waits until untouched topics get their first step.
    mine.forEach((action, round) => {
      if (action.done) return;
      const skipped = action.skipUntil !== null && action.skipUntil > nowMs;
      items.push({
        kind: "action",
        id: action.id,
        course: data.course,
        title: action.title,
        context: topic.title,
        size: topic.size,
        due,
        // round first (wide before deep), then topic order
        score: -(round * 1000 + topic.idx) - (skipped ? 1e6 : 0),
        skipped,
        action,
        topic,
      });
    });
  }
  return items.sort((a, b) => b.score - a.score);
}

/** Exam readiness: how many of the topics an exam covers are done. */
export function examReadiness(exam: Graded, data: CourseData): { done: number; total: number } {
  const covered = data.topics.filter((t) => exam.covers.includes(t.id));
  return { done: covered.filter((t) => topicDone(t, data.actions)).length, total: covered.length };
}
