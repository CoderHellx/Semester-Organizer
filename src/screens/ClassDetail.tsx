import { useState } from "react";
import type { Semester } from "../lib/db";
import { dueOf, formatDue } from "../lib/dates";
import { courseProgress, DOABLE, examReadiness, labelFor, topicDone, totalWeeks, type CourseData } from "../lib/priority";
import { addHomework, deleteCourse, setActionDone, setGradedDone, setTopicDone, updateGraded } from "../lib/store";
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
