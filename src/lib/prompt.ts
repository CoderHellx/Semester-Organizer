/**
 * The prompt sent to the AI (copied by the user into ChatGPT / Claude / Gemini,
 * or sent through an API later). Tuning this text is the single biggest lever
 * on how good the plans are, so keep notes in git history when you change it.
 */
export function buildPrompt(syllabusText: string): string {
  return `You are helping a university student turn a course syllabus into a study plan.
Read the syllabus below and reply with ONLY a JSON object (no explanation), in exactly this format:

{
  "course": { "code": "EEE 391", "title": "Basics of Signals and Systems" },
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
1. TOPICS
   - One topic per teaching unit, in course order. Use the weekly schedule if there is one.
   - If the weekly list has no week numbers, its lines are weeks 1, 2, 3… in order.
   - Ignore class timetables (hours, rooms); they are not topics.
   - If a week says "Cntd", "Continued" or repeats the previous topic, MERGE it into the previous topic and extend week_end. Do not create a separate topic.
   - Weeks that are events, not teaching ("Midterm Exam", "Project Presentations", "Review", "Holiday"), are NOT topics. Exams and presentations go in "graded".
   - If one week lists many unrelated subtopics, you may split it into 2 topics, but keep the total reasonable (usually 6-14 topics).
   - Short, clear titles (max ~8 words). Put the original syllabus line in "source".
   - "size": small (under ~2h of study), medium (~2-5h), big (more than 5h).
2. ACTIONS (2-5 per topic)
   - Concrete steps a student can start right away: read X, solve N problems on Y, implement Z, summarize W.
   - If the syllabus names a textbook, point to likely chapters, but don't invent page numbers.
   - Problem counts are suggestions; bigger topics get more practice.
   - Do NOT include homework submissions here; homework is graded work (see below).
3. GRADED WORK
   - Create one entry per item. If the assessment table says "Homework, count 3, 10%", create 3 entries ("Homework 1", "Homework 2", "Homework 3") with weight 3.33 each. Same for quizzes, projects, mini projects.
   - "weight" is the % of the course grade for THAT SINGLE item.
   - "date": only if the syllabus gives a real calendar date (YYYY-MM-DD). Otherwise null. NEVER invent a date.
   - "week": the week number if the syllabus shows it (e.g. "Week 8: Midterm Exam"). Otherwise null.
   - "covers": 1-based numbers of the topics an exam or quiz covers. Midterm: topics before it. Final: all topics unless the syllabus says otherwise. Homework/projects: the topics they most likely practice, or [] if unknown.
   - Participation/attendance: include it with type "participation".
   - If a workload table lists work that the grading table doesn't (e.g. "Homework 6" with no grade weight), still add those items with weight null and mention it in "warnings".
4. "confidence": "low" when you are guessing (e.g. which topics an exam covers), "high" when the syllabus states it directly.
5. "warnings": list important missing information (exam dates, homework dates, unclear grading).
6. Reply with the JSON only. Use double quotes. No comments, no trailing commas.

SYLLABUS:
"""
${syllabusText.trim()}
"""`;
}
