import { useState } from "react";
import type { Course, Graded, Semester } from "../lib/db";
import { dueOf, formatDue } from "../lib/dates";
import { courseProgress, DOABLE, examReadiness, labelFor, topicDone, totalWeeks, type CourseData } from "../lib/priority";
import { addHomework, deleteCourse, setActionDone, setGradedDone, setGradedScore, setTopicDone, updateGraded } from "../lib/store";
import { formatPct, gradeSummary, neededAverage, parseScore } from "../lib/grades";
import { ProgressBar, SizeTag } from "../components/bits";

export function ClassDetail({ semester, data, onBack, onEdit }: { semester: Semester; data: CourseData; onBack: () => void; onEdit: () => void }) {
  const { course, topics, actions, graded } = data;
  const progress = courseProgress(data);
  const weeks = totalWeeks(topics);
  const exams = graded.filter((g) => !DOABLE.includes(g.type) && g.type !== "participation" && g.covers.length > 0);
  const work = graded.filter((g) => DOABLE.includes(g.type));
  const others = graded.filter((g) => !DOABLE.includes(g.type));
  const [newHw, setNewHw] = useState("");
  const [newHwDate, setNewHwDate] = useState("");

  return (
    <div className="class-detail">
      <button className="ghost" onClick={onBack}>
        ← Classes
      </button>
      <header className="card" style={{ borderTop: `4px solid ${course.color}` }}>
        <div className="row space">
          <h1>{course.code}</h1>
          <button className="ghost" onClick={onEdit}>
            ✎ Edit class
          </button>
        </div>
        <p className="muted">{course.title}</p>
        <ProgressBar pct={progress.pct} color={course.color} label="Course progress" />
        <p className="small">{progress.pct}% done</p>
        {course.warnings.length > 0 && (
          <details className="warnings">
            <summary>{course.warnings.length} note(s) from the syllabus check</summary>
            {course.warnings.map((w, i) => (
              <p key={i}>⚠️ {w}</p>
            ))}
          </details>
        )}
      </header>

      <GradeCard course={course} graded={graded} />

      {exams.length > 0 && (
        <section>
          <h3>Exam readiness</h3>
          <div className="exam-grid">
            {exams.map((e) => {
              const r = examReadiness(e, data);
              const due = dueOf(e, semester.startDate, weeks);
              return (
                <div key={e.id} className="card exam">
                  <div className="row space">
                    <strong>{e.title}</strong>
                    <span className="muted small">{e.weight != null ? `${e.weight}%` : ""}</span>
                  </div>
                  <ProgressBar pct={r.total ? Math.round((r.done / r.total) * 100) : 0} color={course.color} />
                  <div className="small muted">
                    {r.done}/{r.total} topics ready · {formatDue(due)}
                  </div>
                  <label className="small">
                    Real date
                    <input type="date" value={e.date ?? ""} onChange={(ev) => void updateGraded(e.id, { date: ev.target.value || null })} />
                  </label>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section>
        <h3>Topics</h3>
        <ul className="topic-list">
          {topics.map((t, i) => {
            const mine = actions.filter((a) => a.topicId === t.id);
            const isDone = topicDone(t, actions);
            return (
              <li key={t.id} className={`card topic ${isDone ? "is-done" : ""}`}>
                <details>
                  <summary>
                    <input
                      type="checkbox"
                      checked={isDone}
                      onChange={(e) => void setTopicDone(t.id, e.target.checked)}
                      onClick={(e) => e.stopPropagation()}
                      aria-label={`Mark whole topic "${t.title}" done`}
                      title="Tick the whole topic (e.g. you already know it)"
                    />
                    <span className="num">{i + 1}</span>
                    <span className="grow">{t.title}</span>
                    {t.weekStart && <span className="muted small">wk {t.weekStart}{t.weekEnd && t.weekEnd !== t.weekStart ? `–${t.weekEnd}` : ""}</span>}
                    <SizeTag size={t.size} />
                    <span className="muted small">
                      {mine.filter((a) => a.done).length}/{mine.length}
                    </span>
                  </summary>
                  <ul className="actions">
                    {mine.map((a) => (
                      <li key={a.id}>
                        <label>
                          <input type="checkbox" checked={a.done || t.done} disabled={t.done} onChange={(e) => void setActionDone(a.id, e.target.checked)} />
                          <span className={a.done || t.done ? "struck" : ""}>{a.title}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                  {t.source && <p className="muted small">From the syllabus: "{t.source}"</p>}
                </details>
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <h3>Homework & projects</h3>
        <p className="muted small">Separate from topics: knowing the topic doesn't mean the homework is handed in.</p>
        <ul className="topic-list">
          {work.map((g) => (
            <li key={g.id} className={`card graded-row ${g.done ? "is-done" : ""}`}>
              <input type="checkbox" checked={g.done} onChange={(e) => void setGradedDone(g.id, e.target.checked)} aria-label={`Mark ${g.title} done`} />
              <span className="grow">
                {g.title} <span className="muted small">· {labelFor(g.type)}{g.weight != null ? ` · ${Math.round(g.weight * 10) / 10}%` : ""}</span>
              </span>
              <input type="date" value={g.date ?? ""} onChange={(e) => void updateGraded(g.id, { date: e.target.value || null })} aria-label={`Due date of ${g.title}`} />
              <ScoreInput key={`${g.id}:${g.score ?? ""}`} item={g} />
            </li>
          ))}
        </ul>
        <form
          className="row wrap add-hw"
          onSubmit={(e) => {
            e.preventDefault();
            if (!newHw.trim()) return;
            void addHomework(course.id, newHw.trim(), newHwDate || null);
            setNewHw("");
            setNewHwDate("");
          }}
        >
          <input className="grow" value={newHw} onChange={(e) => setNewHw(e.target.value)} placeholder="Add homework, e.g. HW 4" />
          <input type="date" value={newHwDate} onChange={(e) => setNewHwDate(e.target.value)} aria-label="Due date" />
          <button className="ghost" type="submit">
            + Add
          </button>
        </form>
      </section>

      {others.length > 0 && (
        <section>
          <h3>Exams & other grades</h3>
          <p className="muted small">Got a result back? Type it in the score box, like 87 or 45/50.</p>
          <ul className="plain-list">
            {others.map((g) => (
              <li key={g.id}>
                <label>
                  <input type="checkbox" checked={g.done} onChange={(e) => void setGradedDone(g.id, e.target.checked)} /> {g.title}
                </label>{" "}
                <span className="muted small">
                  · {labelFor(g.type)}
                  {g.weight != null ? ` · ${g.weight}%` : ""} · {formatDue(dueOf(g, semester.startDate, weeks))}
                </span>
                <ScoreInput key={`${g.id}:${g.score ?? ""}`} item={g} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <button
        className="danger"
        onClick={() => {
          if (confirm(`Delete ${course.code} and all its progress? This can't be undone.`)) {
            void deleteCourse(course.id);
            onBack();
          }
        }}
      >
        Delete class
      </button>
    </div>
  );
}

/**
 * A small box for your result. You type freely ("45/50"); it's only saved when you
 * leave the box or press Enter. The parent gives it a `key` that includes the saved
 * score, so React re-creates it (with fresh text) whenever the score changes.
 */
function ScoreInput({ item }: { item: Graded }) {
  const [text, setText] = useState(item.score != null ? formatPct(item.score) : "");
  const [bad, setBad] = useState(false);
  const save = () => {
    const v = parseScore(text);
    if (v === "invalid") return setBad(true);
    setBad(false);
    if (v !== (item.score ?? null)) void setGradedScore(item.id, v);
  };
  return (
    <input
      className={`score ${bad ? "bad" : ""}`}
      value={text}
      placeholder="score"
      inputMode="decimal"
      onChange={(e) => setText(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => e.key === "Enter" && save()}
      aria-label={`Your score for ${item.title}`}
      title={bad ? "Type a percent (87) or points (45/50)" : "Your score: 87, 87% or 45/50"}
    />
  );
}

/** "How am I doing?": average so far, best/worst case, and what you need for a target. */
function GradeCard({ course, graded }: { course: Course; graded: Graded[] }) {
  const key = `target:${course.id}`;
  const [target, setTarget] = useState(() => {
    try {
      return Number(localStorage.getItem(key)) || 70;
    } catch {
      return 70;
    }
  });
  const s = gradeSummary(graded);
  if (s.totalWeight === 0) return null; // the syllabus had no weights, nothing to compute

  const need = neededAverage(s, target);
  const remaining = Math.round((s.totalWeight - s.scoredWeight) * 10) / 10;
  const changeTarget = (v: number) => {
    setTarget(v);
    try {
      localStorage.setItem(key, String(v));
    } catch {
      /* private window: just don't remember it */
    }
  };

  return (
    <section className="card grade-card">
      <h3>Grade</h3>
      {s.average === null ? (
        <p className="muted small">No scores yet. When you get a result back, type it in the score box next to it below (like 87 or 45/50).</p>
      ) : (
        <>
          <p>
            <span className="big-num">{formatPct(s.average)}</span>{" "}
            <span className="muted small">average on the {formatPct(s.scoredWeight)} of the grade you've got back</span>
          </p>
          <div className="grade-range" aria-label={`Course grade between ${formatPct(s.min)} and ${formatPct(s.max)}`}>
            <div className="sure" style={{ width: `${Math.min(100, s.min)}%`, background: course.color }} />
            <div className="open" style={{ width: `${Math.max(0, Math.min(100, s.max) - Math.min(100, s.min))}%` }} />
          </div>
          <p className="small muted">
            Course grade: at least {formatPct(s.min)} already earned, at most {formatPct(s.max)} if you ace the rest.
          </p>
        </>
      )}
      <div className="row wrap small target">
        To finish with
        <input type="number" min={0} max={100} value={target} onChange={(e) => changeTarget(Number(e.target.value))} aria-label="Target course grade" />%
        <span>
          {need === null
            ? `: everything is scored, your grade is ${formatPct(s.min)}.`
            : need <= 0
              ? ": you already have it, even with 0 on the rest. 🎉"
              : need > 100
                ? `: out of reach. Even 100% on the remaining ${remaining}% gives ${formatPct(s.max)}.`
                : `you need about ${formatPct(need)} on the remaining ${remaining}% of the grade.`}
        </span>
      </div>
      {Math.abs(s.totalWeight - 100) > 0.5 && (
        <p className="small muted">⚠️ The weights add up to {formatPct(s.totalWeight)}, not 100%, so these numbers are scaled. Fix the weights with ✎ Edit class.</p>
      )}
      {s.unweighted > 0 && (
        <p className="small muted">⚠️ {s.unweighted} scored item(s) have no weight, so they don't count yet. Give them one with ✎ Edit class.</p>
      )}
    </section>
  );
}
