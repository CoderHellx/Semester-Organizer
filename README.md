# 📚 Semester Organizer

**Drop in a syllabus. Get a topic-by-topic checklist and one clear "do this next."**

Most planners make you type every topic, homework and exam by hand. Semester Organizer lets an AI read your syllabus and build the plan for you:

- **Topics** from the weekly schedule, each with 2–5 concrete steps ("Solve 6 Fourier series problems")
- **Graded work** (homework, projects, quizzes, exams) with weights, kept separate from topics, because knowing a topic ≠ homework handed in
- **Exam readiness:** which topics each exam covers, and how many you've finished
- **A "Now" view:** one thing to do next, the next 3 under it, everything else folded away. No timetables.
- **Stuck / skip for now:** push something down for today without deleting it
- **Grades:** type your scores (87 or 45/50), see your average, your best/worst possible grade, and what you need on the rest for a target. "Lowest N dropped" rules included.
- **Lecture slides:** add slides or notes (PDF, PowerPoint, photos) and the AI makes the steps specific to what was taught, keeping your ticks
- **Share a class** with classmates as a link or file, no AI needed on their side
- **Works on your phone:** install it to the home screen, works offline, move your data with one link, reminders on Android and in the calendar file (.ics)
- **Reads almost anything:** PDFs (also scanned ones, with in-browser OCR), photos of a syllabus, saved web pages, PowerPoint, text

It's free, needs no account, and your data stays in your browser.

## How the AI part is free

You don't need an API key. The app gives you a ready-made prompt with your syllabus inside. Paste it into ChatGPT, Claude or Gemini (free versions work), paste the answer back, check it, done.

Want one click instead? Add your own key in Settings: **Gemini** (has a free tier), **Claude**, **ChatGPT (OpenAI)** or **OpenRouter** (has free models). The key stays in your browser and goes only to that company.

## Run it locally

```bash
npm install
npm run dev
```

Then open http://localhost:5173/Semester-Organizer/

```bash
npm test        # unit tests (ranking, AI answer parsing, dates)
npm run build   # production build into dist/
```

## Project layout

```
src/
  lib/
    db.ts        data model + IndexedDB (Dexie)
    draft.ts     the JSON format the AI returns + validation (Zod)
    prompt.ts    the prompt given to the AI ← the most important file to tune
    extract.ts   PDF / web page / text → plain text, in the browser
    priority.ts  ranks what shows up in "Now", progress, exam readiness
    dates.ts     week numbers ↔ dates, estimated exam dates
    store.ts     all reads/writes (save draft, tick, skip, backup)
    grades.ts    scores, weighted average, "what do I need", dropped scores
    ai.ts        own-key providers (gemini.ts, claude.ts, openaiCompat.ts)
    refine.ts    "update from lecture slides" prompt + safety merge
    share.ts     class links/files and device transfer links (compressed into the URL)
    pwa.ts       install + reminders (with public/sw.js, the service worker)
    ics.ts       calendar export with reminders
  screens/       Setup, Now, Classes, AddClass, Review, ClassDetail, EditClass, RefineClass, Incoming, Settings
```

See [PLAN.md](PLAN.md) for the full plan, research on alternatives, and roadmap.

## License

MIT
