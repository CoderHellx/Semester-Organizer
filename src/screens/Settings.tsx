import { useState } from "react";
import type { Semester } from "../lib/db";
import { archiveSemester, exportAll, importAll, updateSemester, type Backup } from "../lib/store";
import { getGeminiKey, getGeminiModel, listGeminiModels, setGeminiKey, setGeminiModel } from "../lib/gemini";
import { useSemesterData } from "../lib/store";
import { buildIcs } from "../lib/ics";

function saveFile(name: string, content: string, type: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

function CalendarExport({ semesterId }: { semesterId: string }) {
  const data = useSemesterData(semesterId) ?? [];
  const { ics, count } = buildIcs(data);
  return (
    <section className="card">
      <h3>Add dates to your calendar</h3>
      <p className="muted small">
        Downloads an .ics file with every exam, homework and project that has a <strong>real</strong> date ({count} right now). Estimated dates are left out.
        Open it, or import it in Google Calendar (Settings → Import & export). After adding new dates, download it again.
      </p>
      <button className="ghost" disabled={count === 0} onClick={() => saveFile("semester-dates.ics", ics, "text/calendar")}>
        Download calendar file
      </button>
    </section>
  );
}

function GeminiSettings() {
  const [saved, setSaved] = useState(getGeminiKey());
  const [input, setInput] = useState("");
  const [models, setModels] = useState<string[]>([]);
  const [model, setModel] = useState(getGeminiModel() ?? "");
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Check the key by listing the models it can use; also picks the best model.
  const check = async (key: string) => {
    setBusy(true);
    setStatus(null);
    try {
      const list = await listGeminiModels(key);
      if (!list.length) throw new Error("This key works but has no usable Gemini text models.");
      setGeminiKey(key);
      setSaved(key);
      setInput("");
      setModels(list);
      const keep = model && list.includes(model) ? model : list[0];
      setModel(keep);
      setGeminiModel(keep);
      setStatus("✓ Key works. Adding a class is now one click.");
    } catch (e) {
      setStatus((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card">
      <h3>AI: your own Gemini key (optional)</h3>
      <p className="muted small">
        With a key, "Add class" reads the syllabus in one click instead of copy-paste. Get a free key at{" "}
        <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
          aistudio.google.com/apikey
        </a>
        . It's saved only in this browser and sent only to Google. Note: on Google's free tier, prompts may be used to improve their products.
      </p>
      {saved ? (
        <>
          <p className="small">
            Key saved: <code>…{saved.slice(-4)}</code>
          </p>
          {models.length > 0 && (
            <label>
              Model
              <select
                value={model}
                onChange={(e) => {
                  setModel(e.target.value);
                  setGeminiModel(e.target.value);
                }}
              >
                {models.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
          )}
          <div className="row wrap">
            <button className="ghost" disabled={busy} onClick={() => void check(saved)}>
              {busy ? "Checking…" : models.length ? "Re-check key" : "Check key & choose model"}
            </button>
            <button
              className="ghost"
              onClick={() => {
                setGeminiKey(null);
                setGeminiModel(null);
                setSaved(null);
                setModels([]);
                setStatus("Key removed.");
              }}
            >
              Remove key
            </button>
          </div>
        </>
      ) : (
        <form
          className="row wrap"
          onSubmit={(e) => {
            e.preventDefault();
            if (input.trim()) void check(input.trim());
          }}
        >
          <input className="grow" type="password" autoComplete="off" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Paste your Gemini API key" />
          <button className="primary" type="submit" disabled={busy || !input.trim()}>
            {busy ? "Checking…" : "Save key"}
          </button>
        </form>
      )}
      {status && <p className="small">{status}</p>}
    </section>
  );
}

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

      <GeminiSettings />

      <CalendarExport semesterId={semester.id} />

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
