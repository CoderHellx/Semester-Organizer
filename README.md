# 📚 Semester Organizer

**Drop in a syllabus. Get a topic-by-topic checklist and one clear "do this next."**

Most planners make you type every topic, homework and exam by hand. Semester Organizer lets an AI read your syllabus and build the plan for you:

- **Topics** from the weekly schedule, each with 2–5 concrete steps ("Solve 6 Fourier series problems")
- **Graded work** (homework, projects, quizzes, exams) with weights, kept separate from topics, because knowing a topic ≠ homework handed in
- **Exam readiness:** which topics each exam covers, and how many you've finished
- **A "Now" view:** one thing to do next, the next 3 under it, everything else folded away. No timetables.
- **Stuck / skip for now:** push something down for today without deleting it

It's free, needs no account, and your data stays in your browser.

## How the AI part is free

You don't need an API key. The app gives you a ready-made prompt with your syllabus inside. Paste it into ChatGPT, Claude or Gemini (free versions work), paste the answer back, check it, done. Support for your own API key is planned.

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
  screens/       Setup, Now, Classes, AddClass, Review, ClassDetail, Settings
```

See [PLAN.md](PLAN.md) for the full plan, research on alternatives, and roadmap.

## License

MIT
