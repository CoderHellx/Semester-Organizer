import { useEffect, useState } from "react";
import type { Semester } from "../lib/db";
import type { Draft } from "../lib/draft";
import { importAll, saveDraft, type Backup } from "../lib/store";
import { isBackup, readClassShare, unpack } from "../lib/share";
import { Review } from "./Review";

/** Opened from a shared class link (#/import/<packed plan>): check it, then add it to this semester. */
export function ImportClass({ semester, packed, onDone, onCancel }: { semester: Semester; packed: string; onDone: (id: string) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    unpack(packed)
      .then((data) => {
        const d = readClassShare(data);
        if (d) setDraft(d);
        else setError("This link doesn't contain a class plan.");
      })
      .catch(() => setError("This link is broken or cut off. Ask for it again, or for the class file instead."));
  }, [packed]);

  if (error) return <p className="error">{error}</p>;
  if (!draft) return <p className="muted">Opening the shared class…</p>;
  return (
    <div className="add-class">
      <h1>Add a shared class</h1>
      <p className="muted small">
        Someone shared their plan for <strong>{draft.course.code || "a class"}</strong>. Check it, change anything you like, then add it. Their ticks and scores are not included.
      </p>
      <Review draft={draft} onChange={setDraft} onBack={onCancel} backLabel="Cancel" saveLabel="Add to my classes" onSave={async () => onDone(await saveDraft(draft, semester.id))} />
    </div>
  );
}

/** Opened from a "move to another device" link (#/transfer/<packed backup>). */
export function TransferIn({ packed, hasData, onDone }: { packed: string; hasData: boolean; onDone: () => void }) {
  const [backup, setBackup] = useState<Backup | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    unpack(packed)
      .then((data) => (isBackup(data) ? setBackup(data) : setError("This link doesn't contain Semester Organizer data.")))
      .catch(() => setError("This link is broken or cut off. Make a new one on your other device."));
  }, [packed]);

  return (
    <div className="app">
      <main>
        <section className="card">
          <h1>Move data to this device</h1>
          {error && <p className="error">{error}</p>}
          {!backup && !error && <p className="muted">Opening…</p>}
          {backup && (
            <>
              <p>
                This link holds {backup.courses.length} class(es) from {backup.semesters.length} semester(s), made on{" "}
                {new Date(backup.exportedAt).toLocaleString()}.
              </p>
              {hasData && <p className="error">This device already has data. It will be replaced by the data in the link.</p>}
              <div className="row wrap">
                <button
                  className="primary"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    await importAll(backup);
                    onDone();
                  }}
                >
                  {hasData ? "Replace and continue" : "Bring it here"}
                </button>
                <button className="ghost" onClick={onDone}>
                  Cancel
                </button>
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
