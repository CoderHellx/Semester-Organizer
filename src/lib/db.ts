import Dexie, { type EntityTable } from "dexie";

/** Rough size of a piece of work. Shown as a small S/M/L tag. */
export type Size = "small" | "medium" | "big";
export type Confidence = "high" | "medium" | "low";

export interface Semester {
  id: string;
  name: string; // e.g. "2026-2027 Fall"
  startDate: string; // ISO date (yyyy-mm-dd) of the Monday of week 1
  archived: boolean;
  createdAt: number;
}

export interface Course {
  id: string;
  semesterId: string;
  code: string; // "EEE 391"
  title: string;
  color: string;
  warnings: string[]; // things the AI couldn't find, shown on the class page
  /** "Lowest N dropped" rules per graded type, e.g. { quiz: 2 }. Missing on older saves. */
  dropLowest?: Partial<Record<GradedType, number>>;
  createdAt: number;
}

/** A topic from the weekly syllabus. Can be ticked done as a whole. */
export interface Topic {
  id: string;
  courseId: string;
  idx: number; // order inside the course
  title: string;
  weekStart: number | null;
  weekEnd: number | null;
  size: Size;
  done: boolean; // ticked as a whole ("I already know this")
  source: string; // the syllabus line it came from
  confidence: Confidence;
}

/** A concrete study step inside a topic ("Solve 8 problems from Ch. 3"). */
export interface Action {
  id: string;
  courseId: string;
  topicId: string;
  idx: number;
  title: string;
  done: boolean;
  skipUntil: number | null; // "stuck / skip for now"
  skipCount: number;
}

export type GradedType =
  | "homework"
  | "project"
  | "quiz"
  | "midterm"
  | "final"
  | "presentation"
  | "participation"
  | "other";

/** Graded work: homework, projects and exams. Separate from topics on purpose:
 *  knowing a topic doesn't mean the homework is done. */
export interface Graded {
  id: string;
  courseId: string;
  idx: number;
  type: GradedType;
  title: string;
  date: string | null; // real date if known (ISO)
  week: number | null; // week from the syllabus, used to estimate a date
  weight: number | null; // % of the course grade for THIS item
  covers: string[]; // topic ids this exam/quiz covers
  size: Size;
  done: boolean;
  /** Your result in % ("45/50" is stored as 90). Missing/null until you enter it. */
  score?: number | null;
  skipUntil: number | null;
  skipCount: number;
  source: string;
  confidence: Confidence;
}

export const db = new Dexie("semester-organizer") as Dexie & {
  semesters: EntityTable<Semester, "id">;
  courses: EntityTable<Course, "id">;
  topics: EntityTable<Topic, "id">;
  actions: EntityTable<Action, "id">;
  graded: EntityTable<Graded, "id">;
};

db.version(1).stores({
  semesters: "id, archived",
  courses: "id, semesterId",
  topics: "id, courseId",
  actions: "id, courseId, topicId",
  graded: "id, courseId",
});

export const uid = () => crypto.randomUUID();

const COLORS = ["#2f7de1", "#d9480f", "#2b8a3e", "#ae3ec9", "#e8590c", "#0c8599", "#c2255c", "#5f3dc4"];
export const pickColor = (n: number) => COLORS[n % COLORS.length];
