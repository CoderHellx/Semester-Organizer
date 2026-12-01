import type { Graded } from "./db";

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
  /** Points earned so far, in "% of the course" units. Used by neededAverage. */
  earned: number;
}

export function gradeSummary(graded: Graded[]): GradeSummary {
  let totalWeight = 0;
  let scoredWeight = 0;
  let earned = 0;
  let unweighted = 0;
  for (const g of graded) {
    const w = g.weight ?? 0;
    const score = g.score ?? null;
    totalWeight += w;
    if (score === null) continue;
    if (w <= 0) unweighted++;
    scoredWeight += w;
    earned += (w * score) / 100;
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
