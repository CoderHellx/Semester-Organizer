import { useEffect, useMemo, useRef, useState } from "react";
import type { Semester } from "../lib/db";
import { formatDue } from "../lib/dates";
import { catchUpItems, examAlerts, rankAll, type CourseData, type NowItem } from "../lib/priority";
import { setActionDone, setGradedDone, skipItem, unskipItem } from "../lib/store";
import { CourseDot, SizeTag } from "../components/bits";

const UNDO_MS = 6000;

export function Now({ semester, data, onAddClass }: { semester: Semester; data: CourseData[]; onAddClass: () => void }) {
  const [leaving, setLeaving] = useState<string | null>(null);
  const [undo, setUndo] = useState<NowItem | null>(null);
  const undoTimer = useRef<number | undefined>(undefined);
  // Catch-up mode: the id of the exam we're focusing on, or null for the normal view.
  const [focusExam, setFocusExam] = useState<string | null>(null);

  const alerts = useMemo(() => examAlerts(data, semester.startDate), [data, semester.startDate]);
  const focus = alerts.find((a) => a.exam.id === focusExam) ?? null;
  const ranked = useMemo(() => (focus ? catchUpItems(focus) : rankAll(data, semester.startDate)), [focus, data, semester.startDate]);
  const active = ranked.filter((i) => !i.skipped);
  const skipped = ranked.filter((i) => i.skipped);

  useEffect(() => () => window.clearTimeout(undoTimer.current), []);

  if (data.length === 0) {
    return (
      <div className="empty card">
        <h2>No classes yet</h2>
        <p className="muted">Add your first class from its syllabus. The app builds the checklist for you.</p>
        <button className="primary" onClick={onAddClass}>
          + Add a class
        </button>
      </div>
    );
  }

  const done = (item: NowItem) => {
    setLeaving(item.id);
    // Let the card slide out before it disappears from the list.
    setTimeout(() => {
      void (item.kind === "action" ? setActionDone(item.id, true) : setGradedDone(item.id, true));
      setLeaving(null);
      setUndo(item);
      window.clearTimeout(undoTimer.current);
      undoTimer.current = window.setTimeout(() => setUndo(null), UNDO_MS);
    }, 250);
  };
  const undoDone = () => {
    if (!undo) return;
    void (undo.kind === "action" ? setActionDone(undo.id, false) : setGradedDone(undo.id, false));
    setUndo(null);
  };
  const skip = (item: NowItem) => void skipItem(item.kind, item.id);

  const [top, ...rest] = active;
  const next = rest.slice(0, 3);
  const later = rest.slice(3);

  return (
    <div className="now">
      {/* Exam soon and not ready: offer catch-up mode */}
      {!focus &&
        alerts.slice(0, 2).map((a) => (
          <div key={a.exam.id} className="alert card">
            <div className="grow">
              <strong>
                {a.data.course.code} {a.exam.title} {formatDue(a.due)}
              </strong>
              <div className="small muted">
                {a.ready}/{a.total} topics ready
              </div>
            </div>
            <button className="primary" onClick={() => setFocusExam(a.exam.id)}>
              Catch-up mode
            </button>
          </div>
        ))}
      {focus && (
        <div className="alert card focus">
          <div className="grow">
            <strong>
              Catch-up: {focus.data.course.code} {focus.exam.title} {formatDue(focus.due)}
            </strong>
            <div className="small muted">
              Only this exam's topics. One step from every topic first, then deeper, so you touch everything even if time runs out.
            </div>
          </div>
          <button className="ghost" onClick={() => setFocusExam(null)}>
            Exit
          </button>
        </div>
      )}

      {!top ? (
        <div className="empty card">
          <h2>🎉 Nothing left {focus ? "for this exam" : "right now"}</h2>
          <p className="muted">
            {skipped.length ? `${skipped.length} skipped item(s) will come back tomorrow.` : focus ? "Every topic is covered. Good luck!" : "Everything is done. Enjoy it."}
          </p>
        </div>
      ) : (
        <>
          <p className="eyebrow">Do this next</p>
          <article className={`card top-item ${leaving === top.id ? "leaving" : ""}`} key={top.id}>
            <div className="item-meta">
              <CourseDot color={top.course.color} />
              <span>{top.course.code}</span>
              <span className="sep">·</span>
              <span>{top.context}</span>
              <SizeTag size={top.size} />
            </div>
            <h2>{top.title}</h2>
            {top.due && (
              <p className="muted">
                {top.kind === "action" ? "For the exam " : "Due "}
                {formatDue(top.due)}
              </p>
            )}
            {top.kind === "graded" && !top.due && <p className="muted">No date yet. Add it on the class page when it's announced.</p>}
            <div className="row">
              <button className="primary big" onClick={() => done(top)}>
                ✓ Done
              </button>
              <button className="ghost" onClick={() => skip(top)} title="Push it down for today without deleting it">
                ⤵ Stuck / skip for now
              </button>
            </div>
          </article>

          {next.length > 0 && <p className="eyebrow">Then</p>}
          <ul className="next-list">
            {next.map((item) => (
              <li key={item.id} className={`card next-item ${leaving === item.id ? "leaving" : ""}`}>
                <button className="check" onClick={() => done(item)} aria-label={`Mark "${item.title}" done`} />
                <div className="grow">
                  <div className="item-title">{item.title}</div>
                  <div className="item-meta small">
                    <CourseDot color={item.course.color} />
                    {item.course.code} · {item.context}
                    {item.due && <> · {formatDue(item.due)}</>}
                  </div>
                </div>
                <SizeTag size={item.size} />
                <button className="ghost icon" onClick={() => skip(item)} title="Stuck / skip for now">
                  ⤵
                </button>
              </li>
            ))}
          </ul>

          {later.length > 0 && (
            <details className="later">
              <summary>Later ({later.length})</summary>
              <ul className="plain-list">
                {later.map((item) => (
                  <li key={item.id}>
                    <CourseDot color={item.course.color} /> <strong>{item.course.code}</strong> {item.title}{" "}
                    <span className="muted small">· {item.context}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}

      {skipped.length > 0 && (
        <details className="later">
          <summary>Skipped for today ({skipped.length})</summary>
          <ul className="plain-list">
            {skipped.map((item) => (
              <li key={item.id}>
                <CourseDot color={item.course.color} /> {item.title}{" "}
                <button className="link" onClick={() => void unskipItem(item.kind, item.id)}>
                  bring back
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}

      {undo && (
        <div className="toast" role="status">
          <span className="grow">✓ {undo.title}</span>
          <button className="link" onClick={undoDone}>
            Undo
          </button>
        </div>
      )}
    </div>
  );
}
