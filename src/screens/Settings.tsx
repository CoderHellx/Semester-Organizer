import { useEffect, useState } from "react";
import type { Semester } from "../lib/db";
import { archiveSemester, exportAll, importAll, updateSemester, type Backup } from "../lib/store";
import { activeProvider, getKey, getModel, listModels, PROVIDERS, setActiveProvider, setKey, setModel, type ProviderId } from "../lib/ai";
import { useSemesterData } from "../lib/store";
import { buildIcs } from "../lib/ics";
import { isBackup, saveFile } from "../lib/share";
import { canInstall, enableReminders, install, isInstalled, isIos, onPwaChange, remindersSupported } from "../lib/pwa";

/** Install as an app (home screen icon, works offline) and background reminders. */
function AppCard() {
  const [, rerender] = useState(0);
  useEffect(() => onPwaChange(() => rerender((n) => n + 1)), []);
  const [msg, setMsg] = useState<string | null>(null);
  const installed = isInstalled();

  return (
    <section className="card">
      <h3>Phone & offline</h3>
      {installed ? (
        <p className="small">✓ Installed. It opens from your home screen and works without internet.</p>
      ) : canInstall() ? (
        <>
          <p className="muted small">Install it like an app: own icon, full screen, works without internet.</p>
          <button className="primary" onClick={() => void install()}>
            Install app
          </button>
        </>
      ) : isIos() ? (
        <p className="muted small">
          To install on iPhone/iPad: open this site in Safari, tap the Share button, then <strong>Add to Home Screen</strong>.
        </p>
      ) : (
        <p className="muted small">
          To install: open the browser menu (⋮) and choose <strong>Install app</strong> or <strong>Add to Home screen</strong>. After the first visit it also works without internet.
        </p>
      )}
      <h4>Reminders</h4>
      {remindersSupported() ? (
        <>
          <p className="muted small">Get a notification for homework and exams due today or tomorrow (only items with a real date). Works on Android with the app installed.</p>
          <button className="ghost" onClick={async () => setMsg(await enableReminders())}>
            Turn on reminders
          </button>
          {msg && <p className="small">{msg}</p>}
        </>
      ) : (
        <p className="muted small">This browser can't send reminders by itself. Use "Add dates to your calendar" below: the file includes alerts the day before each deadline and a week before each exam.</p>
      )}
    </section>
  );
}

function CalendarExport({ semesterId }: { semesterId: string }) {
  const data = useSemesterData(semesterId) ?? [];
  const { ics, count } = buildIcs(data);
  return (
    <section className="card">
      <h3>Add dates to your calendar</h3>
      <p className="muted small">
        Downloads an .ics file with every exam, homework and project that has a <strong>real</strong> date ({count} right now). Estimated dates are left out. Each one comes with a reminder the day before (and a week before exams).
        Open it, or import it in Google Calendar (Settings → Import & export). After adding new dates, download it again.
      </p>
      <button className="ghost" disabled={count === 0} onClick={() => saveFile("semester-dates.ics", ics, "text/calendar")}>
        Download calendar file
      </button>
    </section>
  );
}

/** Choose an AI provider and save your own key for it (optional: copy-paste always works). */
function AiSettings() {
  const [provider, setProvider] = useState<ProviderId>(activeProvider() ?? "gemini");
  const [saved, setSaved] = useState(getKey(provider));
  const [input, setInput] = useState("");
  const [models, setModels] = useState<string[]>([]);
  const [model, setModelState] = useState(getModel(provider) ?? "");
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const info = PROVIDERS[provider];

  const switchTo = (p: ProviderId) => {
    setProvider(p);
    setSaved(getKey(p));
    setModels([]);
    setModelState(getModel(p) ?? "");
    setInput("");
    setStatus(null);
    if (getKey(p)) setActiveProvider(p);
  };

  // Check the key by listing the models it can use; also picks a good default model.
  const check = async (key: string) => {
    setBusy(true);
    setStatus(null);
    try {
      const list = await listModels(provider, key);
      if (!list.length) throw new Error("This key works but has no usable text models.");
      setKey(provider, key);
      setActiveProvider(provider);
      setSaved(key);
      setInput("");
      setModels(list);
      const keep = model && list.includes(model) ? model : list[0];
      setModelState(keep);
      setModel(provider, keep);
      setStatus(`✓ Key works. "Build my plan" now uses ${info.name}.`);
    } catch (e) {
      setStatus((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card">
      <h3>AI: your own key (optional)</h3>
      <p className="muted small">
        With a key, adding a class is one click instead of copy-paste. The key is saved only in this browser and sent only to the company you pick.
      </p>
      <div className="seg" role="tablist" aria-label="AI provider">
        {(Object.keys(PROVIDERS) as ProviderId[]).map((p) => (
          <button key={p} role="tab" aria-selected={p === provider} className={p === provider ? "on" : ""} onClick={() => switchTo(p)}>
            {PROVIDERS[p].name.split(" (")[0]}
            {getKey(p) ? " ✓" : ""}
          </button>
        ))}
      </div>
      <p className="muted small">
        {info.note} Get a key at{" "}
        <a href={info.keyUrl} target="_blank" rel="noreferrer">
          {new URL(info.keyUrl).host}
        </a>
        .
      </p>
      {saved ? (
        <>
          <p className="small">
            Key saved: <code>…{saved.slice(-4)}</code>
            {model && (
              <>
                {" "}
                · model <code>{model}</code>
              </>
            )}
          </p>
          {models.length > 0 && (
            <label>
              Model
              <select
                value={model}
                onChange={(e) => {
                  setModelState(e.target.value);
                  setModel(provider, e.target.value);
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
                setKey(provider, null);
                setModel(provider, null);
                setSaved(null);
                setModels([]);
                setModelState("");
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
          <input className="grow" type="password" autoComplete="off" value={input} onChange={(e) => setInput(e.target.value)} placeholder={`Paste your ${info.name} API key`} />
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

  // Share sheet with the file where the browser supports it (phones, Chrome on Windows), otherwise a download.
  const sendData = async () => {
    const name = `semester-organizer-${new Date().toISOString().slice(0, 10)}.json`;
    const file = new File([JSON.stringify(await exportAll())], name, { type: "application/json" });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: "Semester Organizer data" });
        return setMsg("✓ Sent. On the other device: Settings → Load data from a file.");
      } catch {
        /* share sheet closed: fall back to downloading */
      }
    }
    saveFile(name, await file.text(), "application/json");
    setMsg(`✓ Saved "${name}" to your downloads. Send it to yourself, then on the other device: Settings → Load data from a file.`);
  };

  const upload = async (file: File | undefined) => {
    if (!file) return;
    if (!confirm("Loading replaces everything currently in the app on this device. Continue?")) return;
    try {
      let data: unknown;
      try {
        data = JSON.parse(await file.text());
      } catch {
        throw new Error("This isn't a Semester Organizer data file.");
      }
      if (!isBackup(data)) throw new Error("This isn't a Semester Organizer data file. (A shared class goes in Classes → + Add class.)");
      await importAll(data as Backup);
      setMsg(`✓ Loaded ${data.courses.length} class(es).`);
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

      <AiSettings />

      <AppCard />

      <CalendarExport semesterId={semester.id} />

      <section className="card">
        <h3>Move to your phone / backup</h3>
        <p className="muted small">
          Your data lives only in this browser. To use it on your phone or another computer, send yourself a data file (WhatsApp to yourself, email or
          Google Drive), then on the other device open the app and tap <strong>Load data from a file</strong>. Loading replaces what's there.
          The devices don't stay in sync, so use one of them day to day. The file also works as a backup.
        </p>
        <div className="row wrap">
          <button className="primary" onClick={() => void sendData()}>
            Send my data
          </button>
          <label className="ghost file-btn">
            Load data from a file
            <input type="file" accept=".json,application/json,text/plain" hidden onChange={(e) => void upload(e.target.files?.[0])} />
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
