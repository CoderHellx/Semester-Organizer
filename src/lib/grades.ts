import type { Graded, GradedType } from "./db";

/**
 * Your scores and what they mean for the course grade.
 * A score is stored as a percent (0–100, a bit more for bonus points).
 */

/** Read what the user typed: "87", "87%", "45/50" or "8.5 / 10". "" clears the score. */
export function parseScore(input: string): number | null | "invalid" {
  const s = input.trim().replace(",", ".");
  if (!s) return null;
  const frac = s.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
  const pct = frac ? (Number(frac[2]) > 0 ? (Number(frac[1]) / Number(frac[2])) * 100 : NaN) : Number(s.replace(/%$/, "").trim());
  if (!Number.isFinite(pct) || pct < 0 || pct > 150) return "invalid";
  return Math.round(pct * 10) / 10;
}

export const formatPct = (n: number) => `${Math.round(n * 10) / 10}%`;

export interface GradeSummary {
  /** Sum of all weights in the class (usually 100). */
  totalWeight: number;
  /** Weight of the items you already have a score for. */
  scoredWeight: number;
  /** Your average on the scored items, or null if nothing is scored yet. */
  average: number | null;
  /** Course grade if you get 0 on everything left. */
  min: number;
  /** Course grade if you get 100 on everything left. */
  max: number;
  /** Scored items with no weight (they can't count toward the grade). */
  unweighted: number;
  /** Scores left out by "lowest N dropped" rules. */
  dropped: number;
  /** Points earned so far, in "% of the course" units. Used by neededAverage. */
  earned: number;
}

export function gradeSummary(graded: Graded[], dropLowest: Partial<Record<GradedType, number>> = {}): GradeSummary {
  let totalWeight = 0;
  let scoredWeight = 0;
  let earned = 0;
  let unweighted = 0;
  let dropped = 0;
  const count = (w: number, score: number) => {
    scoredWeight += w;
    earned += (w * score) / 100;
  };

  // Items under a "lowest N dropped" rule are handled as a group, the rest one by one.
  const groups = new Map<GradedType, Graded[]>();
  for (const g of graded) {
    const n = dropLowest[g.type] ?? 0;
    const w = g.weight ?? 0;
    if (n > 0 && w > 0) {
      groups.set(g.type, [...(groups.get(g.type) ?? []), g]);
      continue;
    }
    totalWeight += w;
    const score = g.score ?? null;
    if (score === null) continue;
    if (w <= 0) unweighted++;
    count(w, score);
  }

  for (const [type, items] of groups) {
    const n = dropLowest[type]!;
    const groupWeight = items.reduce((sum, g) => sum + (g.weight ?? 0), 0);
    totalWeight += groupWeight;
    const scores = items.map((g) => g.score ?? null).filter((s): s is number => s !== null).sort((x, y) => x - y);
    if (items.length <= n) {
      // Rule can't apply (e.g. "drop 2" but only 2 quizzes listed): count everything normally.
      for (const g of items) if (g.score != null) count(g.weight ?? 0, g.score);
      continue;
    }
    // The group's total weight is shared by the items that count: 5 quizzes worth 20%, lowest 1
    // dropped → the best 4 count 5% each. Your lowest scores so far are the ones dropped.
    const each = groupWeight / (items.length - n);
    const drop = Math.min(n, scores.length);
    dropped += drop;
    for (const s of scores.slice(drop)) count(each, s);
  }

  // If the weights don't add up to 100 (AI missed something), scale everything to 100.
  const scale = totalWeight > 0 ? 100 / totalWeight : 0;
  return {
    totalWeight,
    scoredWeight,
    average: scoredWeight > 0 ? (earned / scoredWeight) * 100 : null,
    min: earned * scale,
    max: (earned + (totalWeight - scoredWeight)) * scale,
    unweighted,
    dropped,
    earned,
  };
}

/** Average you need on everything not scored yet to end with `target`% in the course.
 *  null when nothing is left. Can be below 0 (already safe) or above 100 (out of reach). */
export function neededAverage(s: GradeSummary, target: number): number | null {
  const remaining = s.totalWeight - s.scoredWeight;
  if (remaining <= 0) return null;
  return ((target / 100) * s.totalWeight - s.earned) / remaining * 100;
}
