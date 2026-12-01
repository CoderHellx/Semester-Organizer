import { useState } from "react";
import { ACCEPTED_FILES, fileToText } from "../lib/extract";
import { buildPrompt } from "../lib/prompt";
import type { Draft } from "../lib/draft";
import { saveDraft } from "../lib/store";
import type { Semester } from "../lib/db";
import { readClassShare } from "../lib/share";
import { AiStep } from "../components/AiStep";
import { Review } from "./Review";

type Step = "input" | "ai" | "review";

export function AddClass({ semester, onDone, onCancel }: { semester: Semester; onDone: (courseId: string) => void; onCancel: () => void }) {
  const [step, setStep] = useState<Step>("input");
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  // null = not reading; otherwise what's happening right now ("Reading page 2 of 5…")
  const [reading, setReading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setReading("Reading…");
    try {
      // A class plan shared by a classmate (.class.json): skip the AI and go straight to checking it.
      if (/\.json$/i.test(file.name)) {
        let shared = null;
        try {
          shared = readClassShare(JSON.parse(await file.text()));
        } catch {
          /* not JSON */
        }
        if (!shared) throw new Error("This .json file isn't a shared class plan. (A full backup is imported in Settings.)");
        setDraft(shared);
        setStep("review");
        return;
      }
      setText(await fileToText(file, setReading));
      setFileName(file.name);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setReading(null);
    }
  };

  const prompt = buildPrompt(text, { semesterName: semester.name, startDate: semester.startDate });

  return (
    <div className="add-class">
      <div className="row space">
        <h1>Add a class</h1>
        <button className="ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
      <ol className="steps">
        <li className={step === "input" ? "on" : ""}>1. Syllabus</li>
        <li className={step === "ai" ? "on" : ""}>2. AI reads it</li>
        <li className={step === "review" ? "on" : ""}>3. Check & save</li>
      </ol>

      {error && <p className="error">{error}</p>}

      {step === "input" && (
        <section className="card">
          <label className={`drop ${reading ? "busy" : ""}`}>
            <input type="file" accept={`${ACCEPTED_FILES},.json`} disabled={!!reading} onChange={(e) => void onFile(e.target.files?.[0])} />
            <span>{reading ?? (fileName ? `📄 ${fileName}` : "Choose a syllabus: PDF (also scanned), photo, web page, text, or a classmate's class file")}</span>
          </label>
          <p className="muted center">or paste the text</p>
          <textarea
            rows={10}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setFileName(null);
            }}
            placeholder="Paste the syllabus here…"
          />
          <div className="row end">
            <span className="muted small">{text.length ? `${text.length.toLocaleString()} characters` : ""}</span>
            <button className="primary" disabled={text.trim().length < 50 || !!reading} onClick={() => setStep("ai")}>
              Next →
            </button>
          </div>
        </section>
      )}

      {step === "ai" && (
        <AiStep
          prompt={prompt}
          onBack={() => setStep("input")}
          onDraft={(d) => {
            setDraft(d);
            setStep("review");
          }}
        />
      )}

      {step === "review" && draft && (
        <Review
          draft={draft}
          onChange={setDraft}
          onBack={() => setStep(text ? "ai" : "input")}
          onSave={async () => {
            const id = await saveDraft(draft, semester.id);
            onDone(id);
          }}
        />
      )}
    </div>
  );
}
