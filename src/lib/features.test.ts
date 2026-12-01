import { describe, expect, it } from "vitest";
import { backupToCode, codeToBackup, pack, readClassShare, unpack } from "./share";
import { mergeRefined, buildRefinePrompt } from "./refine";
import { pptxXmlToText } from "./extract";
import { parseDraft, type Draft } from "./draft";

const plan: Draft = {
  course: { code: "EEE 391", title: "Signals", drop_lowest: {} },
  topics: [
    { _id: "t1", title: "Sinusoids", week_start: 1, week_end: 1, size: "small", actions: ["Read ch. 2"], source: "", confidence: "high" },
    { _id: "t2", title: "Spectrum", week_start: 2, week_end: 2, size: "medium", actions: ["Read ch. 3"], source: "", confidence: "high" },
  ],
  graded: [
    { _id: "g1", type: "midterm", title: "Midterm", date: null, week: 8, weight: 40, covers: [1, 2], size: "big", source: "", confidence: "high" },
    { _id: "g2", type: "homework", title: "HW 1", date: null, week: null, weight: 10, covers: [], size: "medium", source: "", confidence: "high" },
  ],
  warnings: [],
};

describe("sharing", () => {
  it("packs a class into a link-safe string and back", async () => {
    const packed = await pack({ app: "semester-organizer", kind: "class", version: 1, draft: plan });
    expect(packed).toMatch(/^[\w-]+$/); // only URL-safe characters, no "/" (the router splits on it)
    expect(readClassShare(await unpack(packed))?.course.code).toBe("EEE 391");
  });

  it("moves all data as a short text code, even if a chat app wraps it", async () => {
    const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
    const backup = {
      app: "semester-organizer" as const, version: 1 as const, exportedAt: "2026-12-01T00:00:00Z",
      semesters: [{ id: uuid(1), name: "2026 Fall", startDate: "2026-09-14", archived: false, createdAt: 0 }],
      courses: [{ id: uuid(2), semesterId: uuid(1), code: "EEE 391", title: "", color: "#000", warnings: [], createdAt: 0 }],
      topics: [{ id: uuid(3), courseId: uuid(2), idx: 0, title: "Sinusoids", weekStart: 1, weekEnd: 1, size: "small" as const, done: true, source: "", confidence: "high" as const }],
      actions: [{ id: uuid(4), courseId: uuid(2), topicId: uuid(3), idx: 0, title: "Read", done: true, skipUntil: null, skipCount: 0 }],
      graded: [{ id: uuid(5), courseId: uuid(2), idx: 0, type: "midterm" as const, title: "Midterm", date: null, week: 8, weight: 40, covers: [uuid(3)], size: "big" as const, done: true, score: 80, skipUntil: null, skipCount: 0, source: "", confidence: "high" as const }],
    };
    const code = await backupToCode(backup);
    expect(code.startsWith("SEMORG1:")).toBe(true);
    const back = await codeToBackup(`  ${code.slice(0, 20)}\n${code.slice(20)}  `);
    expect(back.graded[0]).toMatchObject({ score: 80, covers: [back.topics[0].id] });
    expect(back.actions[0].topicId).toBe(back.topics[0].id);
    await expect(codeToBackup("hello")).rejects.toThrow(/SEMORG1/);
  });

  it("rejects things that aren't a class plan", () => {
    expect(readClassShare({ hello: 1 })).toBe(null);
  });
});

describe("update from slides", () => {
  it("keeps ids the AI dropped, and never loses graded work", () => {
    const fromAI: Draft = {
      ...plan,
      topics: [
        { ...plan.topics[0], _id: undefined, actions: ["Work through slides 3-9"] }, // AI forgot the _id
        { ...plan.topics[1], title: "Spectrum: basics" },
        { title: "Spectrum: Fourier series", week_start: 3, week_end: 3, size: "medium", actions: ["Solve 4 problems"], source: "", confidence: "high" },
      ],
      graded: [plan.graded[1]], // AI dropped the midterm
    };
    const merged = mergeRefined(plan, fromAI);
    expect(merged.topics.map((t) => t._id)).toEqual(["t1", "t2", undefined]);
    expect(merged.graded.map((g) => g._id).sort()).toEqual(["g1", "g2"]);
    expect(merged.graded.find((g) => g._id === "g1")!.covers).toEqual([1, 2]);
  });

  it("puts the plan with its ids into the prompt", () => {
    expect(buildRefinePrompt(plan, "Slide 1: Fourier")).toContain('"_id": "t1"');
  });
});

describe("files", () => {
  it("reads PowerPoint slide text in slide order", () => {
    const xml = (t: string) => `<p:sld><a:p><a:r><a:t>${t}</a:t></a:r></a:p><a:p><a:r><a:t>A &amp; B</a:t></a:r></a:p></p:sld>`;
    expect(pptxXmlToText([{ num: 10, xml: xml("Ten") }, { num: 2, xml: xml("Two") }])).toBe("--- Slide 2 ---\nTwo\nA & B\n--- Slide 10 ---\nTen\nA & B");
  });
});

describe("dropped scores in AI answers", () => {
  it("keeps known types and ignores junk", () => {
    const r = parseDraft(JSON.stringify({ course: { drop_lowest: { quiz: 2, banana: 1, homework: 0 } }, topics: [{ title: "T" }] }));
    expect(r.ok && r.draft.course.drop_lowest).toEqual({ quiz: 2 });
  });
});
