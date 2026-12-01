import type { Semester } from "../lib/db";
import { daysUntil, dueOf } from "../lib/dates";
import { courseProgress, totalWeeks, type CourseData } from "../lib/priority";
import { ProgressBar } from "../components/bits";
import { formatPct, gradeSummary } from "../lib/grades";

/**
 * Finds the soonest exam/quiz of one class that hasn't happened yet.
 * Returns null if there isn't one.
 */
function nextExam(d: CourseData, semesterStart: string) {
  const upcoming = d.graded
    // 1. keep only exams and quizzes that aren't ticked done
    .filter((g) => !g.done && (g.type === "midterm" || g.type === "final" || g.type === "quiz"))
    // 2. turn each one into { title, due } using the date calculator from dates.ts
    //    (due is the real date, or an estimate from the week, or null if unknown)
    .map((g) => ({ title: g.title, due: dueOf(g, semesterStart, totalWeeks(d.topics)) }))
    // 3. drop the ones with no date, and the ones already in the past
    .filter((x) => x.due !== null && daysUntil(x.due.date) >= 0)
    // 4. soonest first (subtracting two dates gives the difference in milliseconds)
    .sort((a, b) => a.due!.date.getTime() - b.due!.date.getTime());

  return upcoming[0] ?? null; // the first one is the soonest, or null if the list is empty
}

/** "today", "tomorrow", "in 12 days", with "≈" in front when the date is only an estimate. */
function countdown(due: { date: Date; estimated: boolean }) {
  const days = daysUntil(due.date);
  const text = days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;
  return due.estimated ? `≈ ${text}` : text;
}

// Props = the inputs this component gets from its parent (App.tsx), like function arguments.
// `semester` is new: we need its start date to turn "week 8" into a real date.
export function Classes({ semester, data, onOpen, onAdd }: { semester: Semester; data: CourseData[]; onOpen: (id: string) => void; onAdd: () => void }) {
  return (
    <div className="classes">
      <div className="row space">
        <h1>Classes</h1>
        <button className="primary" onClick={onAdd}>
          + Add class
        </button>
      </div>
      {data.length === 0 && <p className="muted">No classes yet. Add one from its syllabus.</p>}
      <div className="class-grid">
        {data.map((d) => {
          const p = courseProgress(d);
          const exam = nextExam(d, semester.startDate);
          const grade = gradeSummary(d.graded, d.course.dropLowest).average; // null until you enter a score
          return (
            <button key={d.course.id} className="card class-card" onClick={() => onOpen(d.course.id)} style={{ borderTop: `4px solid ${d.course.color}` }}>
              <strong>{d.course.code}</strong>
              <span className="muted small">{d.course.title}</span>
              <ProgressBar pct={p.pct} color={d.course.color} />
              <span className="small">
                {p.pct}% done{grade !== null && ` · grade so far ${formatPct(grade)}`}
              </span>
              {/* `exam && (...)` means: only show this part if there is an upcoming exam */}
              {exam && (
                <span className="small muted">
                  {exam.title} {countdown(exam.due!)}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
