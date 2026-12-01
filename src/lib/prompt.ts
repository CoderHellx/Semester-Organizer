/**
 * The prompt sent to the AI (copied by the user into ChatGPT / Claude / Gemini,
 * or sent through an API later). Tuning this text is the single biggest lever
 * on how good the plans are, so keep notes in git history when you change it.
 */
export interface PromptContext {
  semesterName: string; // "2025 Fall"
  startDate: string; // YYYY-MM-DD, first day of week 1
}

/** Tells the AI which semester this is, so dates without a year and "due every Friday" can be resolved. */
function contextBlock(ctx?: PromptContext): string {
  if (!ctx) return "";
  return `SEMESTER: "${ctx.semesterName}". Week 1 starts on ${ctx.startDate} (YYYY-MM-DD). The syllabus may be from an earlier year (e.g. a reused syllabus); if its own dates clearly belong to another year, keep the syllabus's dates and add a warning that they may be outdated.
`;
}

export function buildPrompt(syllabusText: string, context?: PromptContext): string {
  return `You are helping a university student turn a course syllabus into a study plan.
Read the syllabus below and reply with ONLY a JSON object (no explanation), in exactly this format:

{
  "course": { "code": "EEE 391", "title": "Basics of Signals and Systems", "drop_lowest": { "quiz": 1 } },
  "topics": [
    {
      "title": "Fourier series",
      "week_start": 3,
      "week_end": 3,
      "size": "medium",
      "actions": ["Read lecture notes on Fourier series", "Solve 6 Fourier series problems from Ch. 3", "Summarize the key formulas on one page"],
      "source": "Fourier series representation of periodic signals",
      "confidence": "high"
    }
  ],
  "graded": [
    {
      "type": "midterm",
      "title": "Midterm Exam",
      "date": null,
      "week": 8,
      "weight": 40,
      "covers": [1, 2, 3, 4, 5, 6, 7],
      "size": "big",
      "source": "Midterm Exam 1 40",
      "confidence": "medium"
    }
  ],
  "warnings": ["No exam dates in the syllabus"]
}

Rules:
${contextBlock(context)}
0. IGNORE boilerplate: policies, academic integrity, accessibility, office hours, letter-grade scales (A = 90-100…), campus resources. Also ignore website menus and navigation text.
1. TOPICS
   - One topic per teaching unit, in course order. Use the weekly schedule if there is one.
   - If the weekly list has no week numbers, its lines are weeks 1, 2, 3… in order.
   - If the schedule lists dates but not week numbers, work out the week from the date (week 1 = the week the semester starts).
   - If the schedule is by session ("L1", "R1", "Lecture 5") with no weeks or dates, estimate weeks from how many sessions there are per week if the syllabus says it; otherwise leave week_start/week_end null.
   - If the schedule has no topic names (e.g. every class just says "Lecture"), build topics from what IS listed: readings/chapters or exam units (e.g. "Test 2 material: Berger ch. 3-4"). Never invent subject matter the syllabus doesn't mention.
   - Ignore class timetables (hours, rooms); they are not topics.
   - If a week or session says "Cntd", "Continued", "(cont.)" or repeats the previous topic, MERGE it into the previous topic and extend week_end. Do not create a separate topic.
   - Weeks that are events, not teaching ("Midterm Exam", "Project Presentations", "Review", "Holiday"), are NOT topics. Exams and presentations go in "graded".
   - If one week lists many unrelated subtopics, you may split it into 2 topics, but keep the total reasonable (usually 6-14 topics).
   - Short, clear titles (max ~8 words). Put the original syllabus line in "source".
   - "size": small (under ~2h of study), medium (~2-5h), big (more than 5h).
2. ACTIONS (2-5 per topic)
   - Concrete steps a student can start right away: read X, solve N problems on Y, implement Z, summarize W.
   - If the syllabus names a textbook, point to likely chapters, but don't invent page numbers.
   - Problem counts are suggestions; bigger topics get more practice.
   - Do NOT include homework submissions here; homework is graded work (see below).
   - Reading-based courses (history, literature…): read the assigned pages, take notes on key people/events/arguments, make flashcards or a one-page summary, self-test.
3. GRADED WORK
   - Create one entry per item. If the assessment table says "Homework, count 3, 10%", create 3 entries ("Homework 1", "Homework 2", "Homework 3") with weight 3.33 each. Same for quizzes, projects, mini projects.
   - "weight" is the % of the course grade for THAT SINGLE item. If grading is in points, convert to % of the total points (e.g. 100 of 500 pts = 20).
   - Recurring work ("weekly quizzes", "HW due every Tuesday", "10 discussion posts due Thursdays"): one entry per occurrence ("Quiz 1", "Quiz 2"…), weight split evenly. If the syllabus gives a table of their dates use it; if it only gives a pattern ("due every Friday"), compute each date from the semester dates above. Skip weeks the syllabus marks as breaks or exam weeks.
   - "date": the calendar date as YYYY-MM-DD, only if the syllabus states it or a clear pattern gives it. NEVER invent a date.
     - Dates without a year ("Oct 3", "10/03"): use the year that places them inside this semester.
     - Date ranges ("Exam 1: Sep 23 - Sep 26", "Final: week of Dec 15"): use the FIRST day and mention the range in "source".
     - "TBD", "TBA", "to be announced": date null, and add a warning.
   - "week": the week number if the syllabus shows it or you worked it out from the date. Otherwise null.
   - "covers": 1-based numbers of the topics an exam or quiz covers. Midterm: topics before it. Final: all topics unless the syllabus says otherwise. Homework/projects: the topics they most likely practice, or [] if unknown.
   - Participation/attendance: include it with type "participation".
   - "drop_lowest" (in "course"): if the syllabus says the lowest N scores of a type are dropped ("lowest 2 quizzes dropped", "best 5 of 6 homeworks count"), put { "<type>": N } there, e.g. { "quiz": 2 } or { "homework": 1 }. Otherwise {}. Still list every item, and give each one its share of the weight before dropping (6 homeworks worth 30% → 5 each).
   - If a workload table lists work that the grading table doesn't (e.g. "Homework 6" with no grade weight), still add those items with weight null and mention it in "warnings".
4. "confidence": "low" when you are guessing (e.g. which topics an exam covers), "high" when the syllabus states it directly.
5. "warnings": list important missing information (exam dates, homework dates, unclear grading) and rules a student must not miss (lowest scores dropped, minimum grade to take the final, no make-up exams). Keep each warning short.
6. Reply with the JSON only. Use double quotes. No comments, no trailing commas.

SYLLABUS:
"""
${syllabusText.trim()}
"""`;
}
