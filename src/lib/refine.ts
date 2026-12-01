import type { Draft } from "./draft";

/**
 * "Update from lecture slides": the AI gets the class plan as it is now plus the
 * slides/notes text, and returns the same plan with sharper topics and steps.
 * Every saved topic/item carries an "_id"; keeping those lets the app keep your ticks.
 */
export function buildRefinePrompt(plan: Draft, slidesText: string): string {
  return `You are helping a university student keep a study plan up to date.
Below is the CURRENT PLAN for one course (JSON) and the text of LECTURE SLIDES or notes for it.
Use the slides to make the plan more specific, then reply with ONLY the full updated plan as JSON, in exactly the same format.

RULES
1. Keep every "_id" exactly as it is, on the same topic or graded item. New topics/items get no "_id".
2. Topics:
   - Find which topic(s) the slides belong to (by title, week, or content).
   - Make those topics' "actions" concrete for what the slides actually cover: name the key concepts, formulas, methods or slide ranges (e.g. "Work through the Z-transform examples on slides 12-18", "Make a summary of the 3 types of ...", "Re-derive the convolution formula"). 2-5 actions per topic. Actions are short, start with a verb, and are doable in one sitting.
   - If a topic turns out to be two clearly separate subjects, you may split it: keep the "_id" on the first part, the new part gets no "_id".
   - You may fix a topic title if the slides show a clearer name. Keep "week_start"/"week_end" unless the slides state otherwise.
   - Leave topics the slides don't cover unchanged.
   - Set "source" of changed topics to a short quote from the slides, and "confidence" to "high".
3. Graded work: NEVER remove items. Only change a date, weight or covered topics if the slides clearly state it (e.g. "Midterm 2 moved to Nov 12", "HW 4 covers chapters 5-6"). "covers" uses 1-based topic numbers in your returned list.
4. "warnings": keep the existing ones and add any new important announcement from the slides (changed exam date, new assignment, topics excluded from an exam).
5. Reply with the JSON only. Use double quotes. No comments, no trailing commas.

CURRENT PLAN:
${JSON.stringify(plan, null, 1)}

LECTURE SLIDES / NOTES:
"""
${slidesText.trim()}
"""`;
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

/**
 * Safety net for AI mistakes: put back "_id"s the AI dropped (matched by title), and re-add
 * graded items it removed, so a slides update can never silently delete homework or ticks.
 */
export function mergeRefined(current: Draft, refined: Draft): Draft {
  const usedTopic = new Set(refined.topics.map((t) => t._id).filter(Boolean));
  const topics = refined.topics.map((t) => {
    if (t._id && current.topics.some((c) => c._id === t._id)) return t;
    const match = current.topics.find((c) => c._id && !usedTopic.has(c._id) && norm(c.title) === norm(t.title));
    if (!match) return { ...t, _id: undefined };
    usedTopic.add(match._id);
    return { ...t, _id: match._id };
  });

  const usedGraded = new Set(refined.graded.map((g) => g._id).filter(Boolean));
  const graded = refined.graded.map((g) => {
    if (g._id && current.graded.some((c) => c._id === g._id)) return g;
    const match = current.graded.find((c) => c._id && !usedGraded.has(c._id) && norm(c.title) === norm(g.title));
    if (!match) return { ...g, _id: undefined };
    usedGraded.add(match._id);
    return { ...g, _id: match._id };
  });
  // Graded items the AI left out: keep them, with their covered topics remapped to the new topic numbers.
  const newNum = new Map(topics.map((t, i) => [t._id, i + 1]));
  for (const c of current.graded) {
    if (c._id && !usedGraded.has(c._id)) {
      const covers = c.covers.map((n) => newNum.get(current.topics[n - 1]?._id)).filter((n): n is number => n !== undefined);
      graded.push({ ...c, covers });
    }
  }
  return { ...refined, course: { ...current.course, ...refined.course }, topics, graded };
}
