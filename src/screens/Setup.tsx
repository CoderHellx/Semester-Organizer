import { useState } from "react";
import { createSemester } from "../lib/store";
import { toISO } from "../lib/dates";

/** Most recent Monday, a sensible default for "week 1 started on". */
function lastMonday(): string {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return toISO(d);
}

export function Setup() {
  const [name, setName] = useState("");
  const [start, setStart] = useState(lastMonday());

  return (
    <div className="setup card">
      <h1>📚 Semester Organizer</h1>
      <p className="muted">
        Drop in your syllabi. Get a topic-by-topic checklist and one clear "do this next". Everything stays in this browser.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void createSemester(name.trim() || "My semester", start);
        }}
      >
        <label>
          Semester name
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="2026-2027 Fall" autoFocus />
        </label>
        <label>
          First day of week 1
          <input type="date" value={start} onChange={(e) => setStart(e.target.value)} required />
          <small className="muted">Syllabi usually list topics by week. This lets the app turn "week 5" into a date.</small>
        </label>
        <button className="primary" type="submit">
          Start semester
        </button>
      </form>
    </div>
  );
}
