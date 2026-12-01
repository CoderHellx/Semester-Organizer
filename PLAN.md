# Semester Organizer: Plan

> Drop in a syllabus. Get a topic-by-topic checklist and one clear "do this next."

## 1. The idea in one paragraph

Students set up planners by hand, typing every homework, exam and topic, and most give up during that setup. Semester Organizer has an AI read the syllabus (and later the lecture slides). It builds the whole class plan from it: the topics, a few concrete actions for each topic, the graded work, and which exam covers which topics. You review the draft once. After that, the app shows one thing to do next, ticks it off when you're done, and keeps progress bars for each class and each exam. It never builds a timetable.

## 2. What already exists (research, Dec 2026)

| Tool | What it does | Where it stops |
|---|---|---|
| **Sylly** (iOS) | Scans a syllabus PDF or photo, pulls out assignments and exams with due dates, lets you edit them, exports to Apple Calendar. Reportedly also has notes, flashcards and practice tests. | Built around deadlines. iOS only, upload only, Apple Calendar only. |
| **SyllySync, CourseLink, Syllabot, Syllabus AI** (iOS) | Upload a syllabus, get dates on a calendar with reminders. | Calendar or reminder output. No topic-level plan. |
| **Ahead** (iOS, about $30/yr) | Builds a day-by-day study plan from a syllabus. | Day-by-day scheduling, which is the timetable feel we want to avoid. Paid. |
| **MyCoursePilot** (iOS, Pro about $7/mo) | Pulls assignments from PDF, Word or Canvas. | Built around deadlines. Paid. |
| **Coursicle** | Syllabus upload into an assignment tracker. Every extracted row is editable before import. | Deadlines and assignments, not topics. |
| **Duegooder** (web) | Syllabus into a smart calendar with Google Calendar sync. | Calendar only. |
| **Taskade "syllabus → study plan"** | General AI workspace template: schedules, flashcards, topic tracking. | Generic tool that you build up yourself. Needs an account. |
| **MyStudyLife, Notion, Todoist** | General student planners. | Everything is entered by hand. |
| **DIY ChatGPT → CSV → Google Calendar** | A free guide from a university. | Manual work, and only gives dates. |
| **Open source** (syllabus-parser, AI_Calendar) | Syllabus → .ics, or FastAPI + React with calendar sync. | Dates only. Needs a server. |

**What I found:** syllabus → **deadlines/calendar** is already a crowded category, especially on iOS. No tool I found clearly turns a syllabus into a **topic checklist tied to exams** with a single "next" item. Most are also iOS-only, paid, or need an account.

## 3. How we do it better

1. **Topics come first, deadlines second.** Competitors track *due dates*. We track *what you actually need to learn*. Deadlines and exams sit on top of the topics and drive their priority.
2. **Exam coverage map.** The AI links each exam to the topics it covers. That gives an **exam readiness bar** ("Midterm 1: 4/6 topics done"), which nobody else shows.
3. **One thing next, no timetable.** Other tools push calendars and day-by-day schedules. We show one item big and 2–3 below it. "Stuck / skip" pushes an item down without guilt.
4. **Weight-aware priority.** A 30% final outranks a 2% quiz. The order comes from due date, grade weight, exam dependencies and topic order.
5. **Catch-up mode.** If you fall behind before an exam, the app switches to triage: the smallest set of actions that covers the most exam material.
6. **The plan grows with the course.** The syllabus gives the skeleton. Adding lecture slides later fills in subtopics and sharpens the actions.
7. **Trustworthy extraction.** Every AI-extracted item shows the syllabus line it came from, and uncertain fields are flagged ("date unclear"). The review screen is quick because you only check the flagged items.
8. **Free, no account, open source, runs in any browser.** It works on laptop and phone, and data stays on your device. Copy-paste AI mode means it costs $0 for everyone.
9. **Shareable class plans.** Export a class as a file. Classmates import it with no AI needed. Later this could become a community library of course plans in the repo.
10. **Plays well with calendars instead of replacing them.** Deadlines can be exported to an `.ics` file for Google or Apple Calendar, so we don't have to compete on calendar features.

## 4. Decisions so far

| Area | Decision |
|---|---|
| Platform | Web app, static, hosted on GitHub Pages |
| AI | Swappable providers (see §6). Copy-paste mode is the free default, bring-your-own-key is optional, an in-browser model is experimental later |
| Checklist detail | Each topic gets **2–5 concrete actions** ("Read notes on X", "Solve 8 problems from Ch. 4", "Review HW3 solutions") |
| Inputs | v1: syllabus PDF or pasted text. v2: lecture slides and notes |
| Time estimates | Off by default, optional setting |
| Data | Stored on the device (IndexedDB), with JSON export/import for backup and sharing |
| Task sizes | Kept, shown as a small S/M/L tag |
| Ticking topics | A whole topic can be ticked done in one tap. **Homework, projects and quizzes are separate items**, because knowing a topic doesn't mean the homework is done |
| Language | English only for v0.1 |
| Input formats | PDF, pasted text, **and saved web pages (.htm/.html)**, since Bilkent STARS syllabi are web pages |

### What the real syllabi taught us (6 Bilkent STARS syllabi)

- **There are no dates at all.** Each syllabus has a weekly topic list (usually 14 weeks), an assessment table (type, count, % weight) and an ECTS workload table (e.g. "Homework 6").
  → The app asks for the **semester start date** (and optional break weeks). It maps "week N" to a date range, **estimates** exam timing (midterm around the middle, final after the last week), and flags those as *estimated* until the user enters the real date.
- **"Cntd" weeks** continue the previous topic. They should be merged into one topic that spans 2 weeks, not made into a separate topic.
- **Some weeks are events, not topics** ("Midterm Exam", "Project Presentations"). They become graded items or milestones.
- **Homework has a count but no dates** ("Homeworks × 3"). The app creates undated placeholders ("HW 1, HW 2, HW 3"), and the user adds dates as each one is announced.
- STARS pages have a very regular layout, so a **rule-based STARS importer** could get topics and grading with no AI at all, leaving the AI to only write the actions. Planned for v0.2.

### Tested on syllabi from other universities (Dec 2026)

7 public syllabi: Purdue (Calc I, Global History), UT Dallas (Calc I), Utah (Calc I), Berkeley (Calc I), Clarendon College (History), MIT OCW (6.001). Five were PDFs and two were web pages. Problems found and fixed:

| Problem | Example | Fix |
|---|---|---|
| PDF reader split words and numbers | "September 1 7", "Octo ber" | Join PDF text pieces by their position on the page |
| Web page menus mixed into the text | MIT OCW sidebar | Drop nav/header/footer and use `<main>` when present |
| Table rows broken across lines | "L3 / Recursion / Problem set 1 due" on 3 lines | One line per row: `L3 \| Recursion \| Problem set 1 due` |
| PDFs served with a wrong extension | UT Dallas link has no .pdf | Detect PDFs by their first bytes |
| Dates without a year | "Aug 22", "08/26" | The prompt now includes the semester name and start date |
| Grades in points | Clarendon: 100 pts out of 500 | Prompt: convert points to % |
| Exams over a date range or TBD | "Exam 1 (Sep 23 - Sep 26)", "Exam 3: TBD" | Prompt: use the first day, warn on TBD |
| No topic names | Purdue History: every class is "Lecture." | Prompt: build topics from readings or exam units |
| Recurring work | "HW due every Friday", "weekly quizzes" | Prompt: one entry per occurrence, dates computed from the pattern |
| Session-numbered schedules | MIT "L1, R1, L2…" with "(cont.)" | Prompt: merge "(cont.)", estimate weeks or leave them empty |

Still to check: the improved prompt's real answers from Gemini/ChatGPT on these files.

## 5. Screens

1. **Classes:** a list of classes with a progress bar each. "+ Add class" and "New semester" (archives the current term).
2. **Add class → Syllabus intake:** upload a PDF or paste text, then choose an AI mode.
3. **Review draft:** three tabs: Topics (with actions), Graded work (dates and weights), Exam coverage. Flagged fields are highlighted, each item can show its source line, and everything is editable.
4. **Now:** one big item, the next 2–3, and a collapsed "Later." Buttons: ✓ Done and ⤵ Stuck / skip.
5. **Class detail:** topics as an accordion of checklists, plus readiness bars for each exam.
6. **Settings:** AI provider and key, time estimates on/off, export/import, `.ics` export.

## 6. AI design

All providers return the **same JSON**, so the rest of the app doesn't care where it came from.

| Provider | Cost | Notes |
|---|---|---|
| **Copy-paste** (default) | Free | The app shows a prompt and the syllabus text. The user pastes both into free ChatGPT, Claude or Gemini, then pastes the JSON reply back. The app validates it and shows errors in plain language. |
| **Bring your own key** | Free tier or pay per use | The key is stored only in the browser. Free tiers (e.g. Gemini, OpenRouter `:free` models) exist but their limits change, so the app should not promise a specific one. |
| **In-browser model** (later) | Free | WebLLM or Transformers.js. It's a 1–3 GB download, needs WebGPU, and is less accurate. Experimental. |
| **Rule-based fallback** | Free | Regex for dates and "Week N:" lines. It pre-fills dates when no AI is used. |

**Draft output schema:**

```json
{
  "course": { "code": "EEE 391", "title": "...", "term": "Fall 2026" },
  "topics": [
    { "id": "t1", "title": "Fourier Series", "week": 3, "size": "medium",
      "actions": ["Read lecture notes 5-6", "Solve 8 problems, Ch. 3.4"],
      "source": "Week 3: Fourier series representation (Ch. 3)", "confidence": "high" }
  ],
  "graded": [
    { "id": "g1", "type": "midterm", "title": "Midterm 1", "date": "2026-11-12",
      "weight": 25, "covers": ["t1", "t2", "t3"], "source": "...", "confidence": "medium" }
  ],
  "warnings": ["Final exam date not stated in syllabus"]
}
```

PDF text is extracted in the browser with **pdf.js**, so the file is never uploaded anywhere.

## 7. Prioritization (first version, kept simple)

Every pending action gets a score:

- **Urgency:** days until the nearest graded item that depends on it (sooner scores higher).
- **Weight:** the grade weight of that item.
- **Order:** earlier topics come before later ones within the same class.
- **Skip penalty:** each "stuck / skip" pushes the item down for a while.

The highest score goes to "Now." Big items are always split into actions, so the top item is always something you can start right away.

## 8. Tech stack (proposed)

- **Vite + React + TypeScript**, deployed to GitHub Pages
- **IndexedDB** via Dexie for storage
- **pdf.js** for PDF text
- **Zod** to validate the AI's JSON
- No backend in v1

## 9. Roadmap

- ✅ **v0.1 (MVP):** add a class from a syllabus with copy-paste AI, review screen, Now view, checkboxes, progress bars, local storage, stuck/skip, exam readiness bars, backup export/import, "New semester" archive.
- ✅ **v0.2:** edit saved classes, own Gemini key (with retry and model fallback when Gemini is busy), next-exam countdown on class cards, Undo after Done, `.ics` calendar export, catch-up mode.
- ✅ **v0.3:** scores and grade calculator (average so far, best/worst case, what you need for a target grade, "lowest N dropped" rules), tested on syllabi from other universities, share a class as a link or file, update a class from lecture slides (PDF/.pptx/photos), installable app that works offline, move data to another device with a link, reminders (Android notifications + alarms in the .ics file), scanned PDFs and photos via in-browser OCR, own keys for Claude, ChatGPT and OpenRouter besides Gemini.
- **Not possible without a server (by design):** live sync between devices, reminders on iPhone/desktop without the calendar file.
- **Later:** in-browser model, optional time estimates, a community library of class plans.

## 10. Open questions

- Turkish UI after v0.1?
- ~~Bilkent STARS importer~~: dropped. The app must work for any university's syllabus, so effort goes into the general AI path instead.
