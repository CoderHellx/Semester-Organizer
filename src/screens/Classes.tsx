import { courseProgress, type CourseData } from "../lib/priority";
import { ProgressBar } from "../components/bits";

export function Classes({ data, onOpen, onAdd }: { data: CourseData[]; onOpen: (id: string) => void; onAdd: () => void }) {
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
          return (
            <button key={d.course.id} className="card class-card" onClick={() => onOpen(d.course.id)} style={{ borderTop: `4px solid ${d.course.color}` }}>
              <strong>{d.course.code}</strong>
              <span className="muted small">{d.course.title}</span>
              <ProgressBar pct={p.pct} color={d.course.color} />
              <span className="small">{p.pct}% done</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
