import { describe, expect, it } from "vitest";
import { gradeSummary, neededAverage, parseScore } from "./grades";
import type { Graded } from "./db";

const g = (weight: number | null, score: number | null = null): Graded => ({
  id: Math.random().toString(), courseId: "c", idx: 0, type: "midterm", title: "x", date: null, week: null,
  weight, covers: [], size: "medium", done: false, score, skipUntil: null, skipCount: 0, source: "", confidence: "high",
});

describe("parseScore", () => {
  it("reads percents and points", () => {
    expect(parseScore("87")).toBe(87);
    expect(parseScore("87%")).toBe(87);
    expect(parseScore("45/50")).toBe(90);
    expect(parseScore("8,5 / 10")).toBe(85);
    expect(parseScore("")).toBe(null);
    expect(parseScore("abc")).toBe("invalid");
    expect(parseScore("5/0")).toBe("invalid");
  });
});

describe("grade summary", () => {
  it("averages scored items by weight and gives the possible range", () => {
    // Midterm 30% → 80, HW 10% → 100, final 60% not back yet
    const s = gradeSummary([g(30, 80), g(10, 100), g(60)]);
    expect(s.average).toBeCloseTo(85); // (24 + 10) / 40
    expect(s.min).toBeCloseTo(34);
    expect(s.max).toBeCloseTo(94);
    // To end with 70: need (70 - 34) / 60 = 60% on the final
    expect(neededAverage(s, 70)).toBeCloseTo(60);
  });

  it("scales when the weights don't add up to 100", () => {
    const s = gradeSummary([g(25, 80), g(25)]);
    expect(s.min).toBeCloseTo(40);
    expect(s.max).toBeCloseTo(90);
  });

  it("drops the lowest scores and shares the group's weight among the rest", () => {
    // 5 quizzes, 4% each (20% total), lowest 1 dropped → the best 4 count 5% each. Final 80%.
    const quiz = (score: number | null) => ({ ...g(4, score), type: "quiz" as const });
    const s = gradeSummary([quiz(50), quiz(100), quiz(90), quiz(null), quiz(null), g(80)], { quiz: 1 });
    expect(s.dropped).toBe(1);
    expect(s.average).toBeCloseTo(95); // the 50 is dropped
    expect(s.scoredWeight).toBeCloseTo(10); // two quizzes × 5%
    expect(s.max).toBeCloseTo(9.5 + 90); // 2 more quizzes (10%) + final (80%) still open
  });

  it("works for old saved items with no score field", () => {
    const old = { ...g(40) } as Partial<Graded>;
    delete old.score;
    expect(gradeSummary([old as Graded]).average).toBe(null);
  });
});
