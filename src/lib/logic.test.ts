import { describe, expect, it } from "vitest";
import { parseDraft } from "./draft";
import { dueOf, weekOf } from "./dates";
import { catchUpItems, courseProgress, examAlerts, rankCourse, type CourseData } from "./priority";
import { buildIcs } from "./ics";
import { formatRanges, parseRanges } from "../screens/Review";
import type { Action, Graded, Topic } from "./db";

describe("parseDraft", () => {
  const good = {
    course: { code: "EEE 391", title: "Signals" },
    topics: [{ title: "Sinusoids", week_start: 1, week_end: 1, size: "small", actions: ["Read notes"], source: "w1", confidence: "high" }],
    graded: [{ type: "midterm", title: "Midterm", date: null, week: 8, weight: 40, covers: [1], size: "big", source: "", confidence: "low" }],
    warnings: [],
  };

  it("accepts JSON wrapped in a code fence with chatter around it", () => {
    const r = parseDraft("Sure! Here it is:\n```json\n" + JSON.stringify(good) + "\n```\nGood luck!");
    expect(r.ok).toBe(true);
  });

  it("fills in defaults and fixes bad enum values instead of failing", () => {
    const r = parseDraft(JSON.stringify({ course: {}, topics: [{ title: "X", size: "huge" }], graded: [{ type: "exam?", title: "Y", date: "next week" }] }));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.draft.topics[0].size).toBe("medium");
      expect(r.draft.graded[0].type).toBe("other");
      expect(r.draft.graded[0].date).toBeNull();
    }
  });

  it("explains a cut-off answer", () => {
    const r = parseDraft('{"course": {"code": "A"}, "topics": [{"title": "B"');
    expect(r.ok).toBe(false);
  });

  it("rejects an answer without topics", () => {
    expect(parseDraft('{"course": {}, "topics": []}').ok).toBe(false);
  });
});

describe("ranges", () => {
  it("round-trips", () => {
    expect(parseRanges("1-3, 5, 7-8")).toEqual([1, 2, 3, 5, 7, 8]);
    expect(formatRanges([1, 2, 3, 5, 7, 8])).toBe("1-3, 5, 7-8");
  });
});

describe("dates", () => {
  it("counts weeks from the semester start", () => {
    expect(weekOf("2026-09-14", new Date(2026, 8, 14))).toBe(1);
    expect(weekOf("2026-09-14", new Date(2026, 8, 22))).toBe(2);
  });
  it("estimates a midterm when the syllabus has no date", () => {
    const due = dueOf({ date: null, week: null, type: "midterm" }, "2026-09-14", 14);
    expect(due?.estimated).toBe(true);
  });
  it("does not invent dates for homework", () => {
    expect(dueOf({ date: null, week: null, type: "homework" }, "2026-09-14", 14)).toBeNull();
  });
});

function course(): CourseData {
  const topic = (id: string, idx: number, week: number): Topic => ({
    id, courseId: "c", idx, title: id, weekStart: week, weekEnd: week, size: "medium", done: false, source: "", confidence: "high",
  });
  const action = (id: string, topicId: string, idx: number): Action => ({
    id, courseId: "c", topicId, idx, title: id, done: false, skipUntil: null, skipCount: 0,
  });
  const graded = (g: Partial<Graded> & Pick<Graded, "id" | "type">): Graded => ({
    courseId: "c", idx: 0, title: g.id, date: null, week: null, weight: null, covers: [], size: "medium", done: false, skipUntil: null, skipCount: 0, source: "", confidence: "high", ...g,
  });
  return {
    course: { id: "c", semesterId: "s", code: "T 101", title: "", color: "#000", warnings: [], createdAt: 0 },
    topics: [topic("t1", 0, 1), topic("t2", 1, 2), topic("t9", 2, 12)],
    actions: [action("a1", "t1", 0), action("a2", "t1", 1), action("b1", "t2", 0), action("z1", "t9", 0)],
    graded: [
      graded({ id: "mid", type: "midterm", date: "2026-10-09", weight: 40, covers: ["t1", "t2"] }),
      graded({ id: "hw1", type: "homework", weight: 5 }),
    ],
  };
}

describe("ranking", () => {
  const now = new Date(2026, 9, 1); // Oct 1, week 3, midterm in 8 days

  it("puts topics for the upcoming exam above topics not taught yet", () => {
    const ranked = rankCourse(course(), "2026-09-14", now).sort((a, b) => b.score - a.score);
    const order = ranked.map((r) => r.id);
    expect(order.indexOf("a1")).toBeLessThan(order.indexOf("z1"));
    expect(order.indexOf("a1")).toBeLessThan(order.indexOf("a2")); // steps stay in order
  });

  it("never shows exams themselves as tasks", () => {
    const ranked = rankCourse(course(), "2026-09-14", now);
    expect(ranked.find((r) => r.id === "mid")).toBeUndefined();
    expect(ranked.find((r) => r.id === "hw1")).toBeDefined();
  });

  it("drops a skipped item to the bottom", () => {
    const data = course();
    data.actions[0].skipUntil = now.getTime() + 1000;
    const ranked = rankCourse(data, "2026-09-14", now).sort((a, b) => b.score - a.score);
    expect(ranked[ranked.length - 1].id).toBe("a1");
    expect(ranked[ranked.length - 1].skipped).toBe(true);
  });

  it("ticking a whole topic removes its steps but keeps homework", () => {
    const data = course();
    data.topics[0].done = true;
    const ids = rankCourse(data, "2026-09-14", now).map((r) => r.id);
    expect(ids).not.toContain("a1");
    expect(ids).toContain("hw1");
  });
});

describe("catch-up mode", () => {
  const now = new Date(2026, 9, 1); // midterm (Oct 9) is 8 days away

  it("flags an exam within 2 weeks that isn't ready", () => {
    const alerts = examAlerts([course()], "2026-09-14", now);
    expect(alerts.map((a) => a.exam.id)).toEqual(["mid"]);
    expect(alerts[0]).toMatchObject({ days: 8, ready: 0, total: 2 });
  });

  it("goes wide before deep: first step of every topic, then second steps", () => {
    const [alert] = examAlerts([course()], "2026-09-14", now);
    expect(catchUpItems(alert, now).map((i) => i.id)).toEqual(["a1", "b1", "a2"]);
  });

  it("after finishing a step, an untouched topic comes before the started one", () => {
    const data = course();
    data.actions[0].done = true; // a1 done → topic t1 started
    const [alert] = examAlerts([data], "2026-09-14", now);
    expect(catchUpItems(alert, now).map((i) => i.id)).toEqual(["b1", "a2"]);
  });

  it("only includes topics the exam covers", () => {
    const [alert] = examAlerts([course()], "2026-09-14", now);
    expect(catchUpItems(alert, now).map((i) => i.id)).not.toContain("z1");
  });

  it("stops flagging once every topic is done", () => {
    const data = course();
    data.topics.forEach((t) => (t.done = true));
    expect(examAlerts([data], "2026-09-14", now)).toEqual([]);
  });
});

describe("calendar export", () => {
  it("only includes real dates, as all-day events", () => {
    const data = course();
    data.graded.push({ ...data.graded[1], id: "hw2", title: "HW 2, part A", date: "2026-10-20" });
    const { ics, count } = buildIcs([data]);
    expect(count).toBe(2); // midterm + hw2, not the undated hw1
    expect(ics).toContain("DTSTART;VALUE=DATE:20261009");
    expect(ics).toContain("DTEND;VALUE=DATE:20261010");
    expect(ics).toContain("SUMMARY:T 101: HW 2\\, part A");
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    // reminders: the midterm gets 2 (day before + week before), the homework 1
    expect(ics.match(/BEGIN:VALARM/g)?.length).toBe(3);
    expect(ics).toContain("TRIGGER:-P6DT15H");
  });
});

describe("progress", () => {
  it("counts a ticked topic as fully done", () => {
    const data = course();
    const before = courseProgress(data).pct;
    data.topics[0].done = true;
    expect(courseProgress(data).pct).toBeGreaterThan(before);
  });
});
