import { useLiveQuery } from "dexie-react-hooks";
import { db, pickColor, uid, type Action, type Course, type Graded, type GradedType, type Semester, type Topic } from "./db";
import type { Draft } from "./draft";
import type { CourseData } from "./priority";

// ---------- reading ----------

export function useActiveSemester(): Semester | null | undefined {
  return useLiveQuery(async () => (await db.semesters.filter((s) => !s.archived).first()) ?? null, []);
}

/** All courses of a semester with their topics/actions/graded, kept live. */
export function useSemesterData(semesterId: string | undefined): CourseData[] | undefined {
  return useLiveQuery(async () => {
    if (!semesterId) return [];
    const courses = (await db.courses.where("semesterId").equals(semesterId).toArray()).sort((a, b) => a.createdAt - b.createdAt);
    return Promise.all(courses.map(loadCourse));
  }, [semesterId]);
}

export async function loadCourse(course: Course): Promise<CourseData> {
  const [topics, actions, graded] = await Promise.all([
    db.topics.where("courseId").equals(course.id).sortBy("idx"),
    db.actions.where("courseId").equals(course.id).sortBy("idx"),
    db.graded.where("courseId").equals(course.id).sortBy("idx"),
  ]);
  return { course, topics, actions, graded };
}

// ---------- semesters ----------

export async function createSemester(name: string, startDate: string): Promise<string> {
  const id = uid();
  await db.semesters.add({ id, name, startDate, archived: false, createdAt: Date.now() });
  return id;
}

export async function updateSemester(id: string, changes: Partial<Semester>) {
  await db.semesters.update(id, changes);
}

/** "New semester": archive the current one (kept in the database), start clean. */
export async function archiveSemester(id: string) {
  await db.semesters.update(id, { archived: true });
}

// ---------- saving an AI draft ----------

export async function saveDraft(draft: Draft, semesterId: string): Promise<string> {
  const courseId = uid();
  const count = await db.courses.where("semesterId").equals(semesterId).count();
  const topicIds = draft.topics.map(() => uid());

  const course: Course = {
    id: courseId,
    semesterId,
    code: draft.course.code.trim() || "Untitled",
    title: draft.course.title.trim(),
    color: pickColor(count),
    warnings: draft.warnings,
    dropLowest: draft.course.drop_lowest,
    createdAt: Date.now(),
  };
  const topics: Topic[] = draft.topics.map((t, i) => ({
    id: topicIds[i],
    courseId,
    idx: i,
    title: t.title.trim(),
    weekStart: t.week_start,
    weekEnd: t.week_end ?? t.week_start,
    size: t.size,
    done: false,
    source: t.source,
    confidence: t.confidence,
  }));
  const actions: Action[] = draft.topics.flatMap((t, i) =>
    // Blank lines can be left over from editing steps on the review screen.
    t.actions.map((a) => a.trim()).filter(Boolean).map((title, j) => ({
      id: uid(),
      courseId,
      topicId: topicIds[i],
      idx: j,
      title,
      done: false,
      skipUntil: null,
      skipCount: 0,
    })),
  );
  const graded: Graded[] = draft.graded.map((g, i) => ({
    id: uid(),
    courseId,
    idx: i,
    type: g.type,
    title: g.title.trim(),
    date: g.date,
    week: g.week,
    weight: g.weight,
    covers: g.covers.filter((n) => n >= 1 && n <= topicIds.length).map((n) => topicIds[n - 1]),
    size: g.size,
    done: false,
    skipUntil: null,
    skipCount: 0,
    source: g.source,
    confidence: g.confidence,
  }));

  await db.transaction("rw", [db.courses, db.topics, db.actions, db.graded], async () => {
    await db.courses.add(course);
    await db.topics.bulkAdd(topics);
    await db.actions.bulkAdd(actions);
    await db.graded.bulkAdd(graded);
  });
  return courseId;
}

// ---------- editing a saved class ----------

/** Turn a saved class back into a Draft so the same review screen can edit it. */
export function courseToDraft({ course, topics, actions, graded }: CourseData): Draft {
  const topicNum = new Map(topics.map((t, i) => [t.id, i + 1]));
  return {
    course: { code: course.code, title: course.title, drop_lowest: course.dropLowest ?? {} },
    topics: topics.map((t) => ({
      _id: t.id,
      title: t.title,
      week_start: t.weekStart,
      week_end: t.weekEnd,
      size: t.size,
      actions: actions.filter((a) => a.topicId === t.id).map((a) => a.title),
      source: t.source,
      confidence: t.confidence,
    })),
    graded: graded.map((g) => ({
      _id: g.id,
      type: g.type,
      title: g.title,
      date: g.date,
      week: g.week,
      weight: g.weight,
      covers: g.covers.map((id) => topicNum.get(id)).filter((n): n is number => n !== undefined),
      size: g.size,
      source: g.source,
      confidence: g.confidence,
    })),
    warnings: course.warnings,
  };
}

/**
 * Save an edited class without losing progress:
 * topics/items with an `_id` are updated (ticks kept), new ones are added,
 * removed ones are deleted. Steps keep their tick if their text didn't change.
 */
export async function updateCourseFromDraft(courseId: string, draft: Draft) {
  await db.transaction("rw", [db.courses, db.topics, db.actions, db.graded], async () => {
    const oldTopics = await db.topics.where("courseId").equals(courseId).toArray();
    const oldActions = await db.actions.where("courseId").equals(courseId).toArray();
    const oldGraded = await db.graded.where("courseId").equals(courseId).toArray();

    await db.courses.update(courseId, { code: draft.course.code.trim() || "Untitled", title: draft.course.title.trim(), dropLowest: draft.course.drop_lowest });

    // Topics
    const topicIds = draft.topics.map((t) => (t._id && oldTopics.some((o) => o.id === t._id) ? t._id : uid()));
    const keptTopics = new Set(topicIds);
    for (const old of oldTopics) {
      if (!keptTopics.has(old.id)) {
        await db.actions.where("topicId").equals(old.id).delete();
        await db.topics.delete(old.id);
      }
    }
    for (const [i, t] of draft.topics.entries()) {
      const id = topicIds[i];
      const old = oldTopics.find((o) => o.id === id);
      await db.topics.put({
        id,
        courseId,
        idx: i,
        title: t.title.trim(),
        weekStart: t.week_start,
        weekEnd: t.week_end ?? t.week_start,
        size: t.size,
        done: old?.done ?? false,
        source: old?.source ?? t.source,
        confidence: "high", // a human checked it
      });

      // Steps: match by text so unchanged steps keep their tick.
      const pool = oldActions.filter((a) => a.topicId === id);
      const titles = t.actions.map((a) => a.trim()).filter(Boolean);
      const used = new Set<string>();
      for (const [j, title] of titles.entries()) {
        const match = pool.find((a) => !used.has(a.id) && a.title === title);
        if (match) {
          used.add(match.id);
          await db.actions.update(match.id, { idx: j });
        } else {
          await db.actions.add({ id: uid(), courseId, topicId: id, idx: j, title, done: false, skipUntil: null, skipCount: 0 });
        }
      }
      await db.actions.bulkDelete(pool.filter((a) => !used.has(a.id)).map((a) => a.id));
    }

    // Graded work
    const keptGraded = new Set<string>();
    for (const [i, g] of draft.graded.entries()) {
      const old = g._id ? oldGraded.find((o) => o.id === g._id) : undefined;
      const id = old?.id ?? uid();
      keptGraded.add(id);
      await db.graded.put({
        id,
        courseId,
        idx: i,
        type: g.type,
        title: g.title.trim(),
        date: g.date,
        week: g.week,
        weight: g.weight,
        covers: g.covers.filter((n) => n >= 1 && n <= topicIds.length).map((n) => topicIds[n - 1]),
        size: g.size,
        done: old?.done ?? false,
        score: old?.score ?? null, // editing the class keeps your scores
        skipUntil: old?.skipUntil ?? null,
        skipCount: old?.skipCount ?? 0,
        source: old?.source ?? g.source,
        confidence: "high",
      });
    }
    await db.graded.bulkDelete(oldGraded.filter((o) => !keptGraded.has(o.id)).map((o) => o.id));
  });
}

// ---------- ticking things off ----------

export async function setActionDone(id: string, done: boolean) {
  await db.actions.update(id, { done, skipUntil: null });
}

export async function setGradedDone(id: string, done: boolean) {
  await db.graded.update(id, { done, skipUntil: null });
}

/** Tick a whole topic (e.g. "I already know this"). Homework stays separate on purpose. */
export async function setTopicDone(topicId: string, done: boolean) {
  await db.transaction("rw", [db.topics, db.actions], async () => {
    await db.topics.update(topicId, { done });
    if (!done) {
      // Un-ticking the topic re-opens its steps so they show up again.
      await db.actions.where("topicId").equals(topicId).modify({ done: false });
    }
  });
}

const SKIP_MS = 24 * 60 * 60 * 1000;

/** "Stuck / skip for now": hide it for a day, then let it come back slightly lower. */
export async function skipItem(kind: "action" | "graded", id: string) {
  const table = kind === "action" ? db.actions : db.graded;
  const item = await table.get(id);
  if (!item) return;
  await table.update(id, { skipUntil: Date.now() + SKIP_MS, skipCount: item.skipCount + 1 });
}

export async function unskipItem(kind: "action" | "graded", id: string) {
  const table = kind === "action" ? db.actions : db.graded;
  await table.update(id, { skipUntil: null });
}

export async function updateGraded(id: string, changes: Partial<Graded>) {
  await db.graded.update(id, changes);
}

/** "Lowest N of this type are dropped" (0 removes the rule). */
export async function setDropLowest(courseId: string, type: GradedType, n: number) {
  const course = await db.courses.get(courseId);
  if (!course) return;
  const rules = { ...course.dropLowest };
  if (n > 0) rules[type] = n;
  else delete rules[type];
  await db.courses.update(courseId, { dropLowest: rules });
}

/** Save your result. Getting a score back means it's handed in, so it's also ticked done. */
export async function setGradedScore(id: string, score: number | null) {
  await db.graded.update(id, score === null ? { score } : { score, done: true, skipUntil: null });
}

export async function addHomework(courseId: string, title: string, date: string | null) {
  const idx = await db.graded.where("courseId").equals(courseId).count();
  await db.graded.add({
    id: uid(),
    courseId,
    idx,
    type: "homework",
    title,
    date,
    week: null,
    weight: null,
    covers: [],
    size: "medium",
    done: false,
    skipUntil: null,
    skipCount: 0,
    source: "added by you",
    confidence: "high",
  });
}

export async function deleteCourse(courseId: string) {
  await db.transaction("rw", [db.courses, db.topics, db.actions, db.graded], async () => {
    await db.topics.where("courseId").equals(courseId).delete();
    await db.actions.where("courseId").equals(courseId).delete();
    await db.graded.where("courseId").equals(courseId).delete();
    await db.courses.delete(courseId);
  });
}

// ---------- backup / sharing ----------

export interface Backup {
  app: "semester-organizer";
  version: 1;
  exportedAt: string;
  semesters: Semester[];
  courses: Course[];
  topics: Topic[];
  actions: Action[];
  graded: Graded[];
}

export async function exportAll(): Promise<Backup> {
  return {
    app: "semester-organizer",
    version: 1,
    exportedAt: new Date().toISOString(),
    semesters: await db.semesters.toArray(),
    courses: await db.courses.toArray(),
    topics: await db.topics.toArray(),
    actions: await db.actions.toArray(),
    graded: await db.graded.toArray(),
  };
}

/** Replace everything with a backup file. */
export async function importAll(backup: Backup) {
  if (backup.app !== "semester-organizer" || backup.version !== 1) throw new Error("This isn't a Semester Organizer backup file.");
  await db.transaction("rw", [db.semesters, db.courses, db.topics, db.actions, db.graded], async () => {
    await Promise.all([db.semesters.clear(), db.courses.clear(), db.topics.clear(), db.actions.clear(), db.graded.clear()]);
    await db.semesters.bulkAdd(backup.semesters);
    await db.courses.bulkAdd(backup.courses);
    await db.topics.bulkAdd(backup.topics);
    await db.actions.bulkAdd(backup.actions);
    await db.graded.bulkAdd(backup.graded);
  });
}
