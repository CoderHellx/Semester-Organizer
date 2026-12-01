import { z } from "zod";

/**
 * The "draft" is what the AI returns after reading a syllabus.
 * Every AI provider (copy-paste, own API key, in-browser model) must return this shape.
 * The schema is lenient: missing optional fields get defaults, so a slightly
 * imperfect answer from a free chatbot still works.
 */

const size = z.enum(["small", "medium", "big"]).catch("medium");
const confidence = z.enum(["high", "medium", "low"]).catch("medium");
const optNum = z.coerce.number().int().positive().nullable().catch(null);

// `_id` is never sent by the AI. It's set when editing a saved class, so edits can
// update the existing topic/item (and keep its ticks) instead of creating a new one.
export const draftTopicSchema = z.object({
  _id: z.string().optional(),
  title: z.string().min(1),
  week_start: optNum,
  week_end: optNum,
  size,
  actions: z.array(z.string().min(1)).default([]),
  source: z.string().default(""),
  confidence,
});

export const gradedTypes = [
  "homework",
  "project",
  "quiz",
  "midterm",
  "final",
  "presentation",
  "participation",
  "other",
] as const;

export const draftGradedSchema = z.object({
  _id: z.string().optional(),
  type: z.enum(gradedTypes).catch("other"),
  title: z.string().min(1),
  date: z
    .preprocess(
      // tolerate "2025-9-5" → "2025-09-05"
      (v) => (typeof v === "string" ? v.trim().replace(/^(\d{4})-(\d{1,2})-(\d{1,2})$/, (_, y, m, d) => `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`) : v),
      z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
    )
    .catch(null),
  week: optNum,
  weight: z
    .preprocess((v) => (typeof v === "string" ? v.replace(/%/g, "").trim() : v), z.coerce.number().min(0).max(100).nullable())
    .catch(null),
  covers: z.array(z.coerce.number().int().positive()).default([]), // 1-based topic numbers
  size,
  source: z.string().default(""),
  confidence,
});

export const draftSchema = z.object({
  course: z.object({
    code: z.string().default(""),
    title: z.string().default(""),
    // "lowest 2 quizzes are dropped" → { "quiz": 2 }
    drop_lowest: z
      .record(z.coerce.number().int().min(0))
      .transform((r) => Object.fromEntries(Object.entries(r).filter(([k, n]) => (gradedTypes as readonly string[]).includes(k) && n > 0)))
      .catch({})
      .default({}),
  }),
  topics: z.array(draftTopicSchema).min(1, "The answer has no topics."),
  graded: z.array(draftGradedSchema).default([]),
  warnings: z.array(z.string()).default([]),
});

export type Draft = z.infer<typeof draftSchema>;
export type DraftTopic = z.infer<typeof draftTopicSchema>;
export type DraftGraded = z.infer<typeof draftGradedSchema>;

export type ParseResult = { ok: true; draft: Draft } | { ok: false; error: string };

/** Turn whatever the chatbot replied into a validated Draft, with readable errors. */
export function parseDraft(reply: string): ParseResult {
  const text = reply.trim();
  if (!text) return { ok: false, error: "Paste the AI's answer first." };

  // Chatbots often wrap JSON in ```json fences or add a sentence before/after it.
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  let candidate = fenced ? fenced[1] : text;
  const first = candidate.indexOf("{");
  const last = candidate.lastIndexOf("}");
  if (first === -1 || last <= first) {
    return { ok: false, error: "Couldn't find any JSON in the answer. Make sure you copied the whole reply." };
  }
  candidate = candidate.slice(first, last + 1);

  let data: unknown;
  try {
    data = JSON.parse(candidate);
  } catch (e) {
    return {
      ok: false,
      error: `The JSON is broken (${(e as Error).message}). The answer may have been cut off; ask the AI to "continue" or "send the full JSON again".`,
    };
  }

  const result = draftSchema.safeParse(data);
  if (!result.success) {
    const issue = result.error.issues[0];
    return { ok: false, error: `The JSON doesn't match the expected format at "${issue.path.join(".")}": ${issue.message}` };
  }
  return { ok: true, draft: result.data };
}
