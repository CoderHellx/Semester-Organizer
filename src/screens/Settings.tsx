import { useState } from "react";
import type { Semester } from "../lib/db";
import { archiveSemester, exportAll, importAll, updateSemester, type Backup } from "../lib/store";

export function Settings({ semester }: { semester: Semester }) {
  const [msg, setMsg] = useState<string | null>(null);

  const download = async () => {
    const data = await exportAll();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `semester-organizer-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const upload = async (file: File | undefined) => {
    if (!file) return;
    if (!confirm("Importing replaces everything currently in the app. Continue?")) return;
    try {
      await importAll(JSON.parse(await file.text()) as Backup);
      setMsg("Backup imported.");
    } catch (e) {
      setMsg(`Import failed: ${(e as Error).message}`);
    }
  };

  return (
    <div className="settings">
      <h1>Settings</h1>
      <section className="card">
        <h3>This semester</h3>
        <label>
          Name
          <input defaultValue={semester.name} onBlur={(e) => void updateSemester(semester.id, { name: e.target.value })} />
        </label>
        <label>
          First day of week 1
          <input type="date" value={semester.startDate} onChange={(e) => e.target.value && void updateSemester(semester.id, { startDate: e.target.value })} />
        </label>
      </section>

      <section className="card">
        <h3>Backup</h3>
        <p className="muted small">Your data lives only in this browser. Download a backup now and then, or to move to another device.</p>
        <div className="row wrap">
          <button className="ghost" onClick={() => void download()}>
            Download backup
          </button>
          <label className="ghost file-btn">
            Import backup
            <input type="file" accept=".json" hidden onChange={(e) => void upload(e.target.files?.[0])} />
          </label>
        </div>
        {msg && <p className="small">{msg}</p>}
      </section>

      <section className="card">
        <h3>New semester</h3>
        <p className="muted small">Archives "{semester.name}" (kept in backups) and starts clean.</p>
        <button
          className="danger"
          onClick={() => {
            if (confirm(`Archive "${semester.name}" and start a new semester?`)) void archiveSemester(semester.id);
          }}
        >
          Start a new semester
        </button>
      </section>
    </div>
  );
}
