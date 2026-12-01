import { useMemo, useState } from "react";
import type { CourseData } from "../lib/priority";
import type { Draft } from "../lib/draft";
import { courseToDraft, updateCourseFromDraft } from "../lib/store";
import { ACCEPTED_FILES, fileToText } from "../lib/extract";
import { buildRefinePrompt, mergeRefined } from "../lib/refine";
import { AiStep } from "../components/AiStep";
import { Review } from "./Review";

type Step = "input" | "ai" | "review";

/** Add lecture slides or notes to a saved class: the AI makes its topics and steps more specific. */
export function RefineClass({ data, onDone }: { data: CourseData; onDone: () => void }) {
  const current = useMemo(() => courseToDraft(data), [data]);
  const [step, setStep] = useState<Step>("input");
  const [files, setFiles] = useState<{ name: string; text: string }[]>([]);
  const [pasted, setPasted] = useState("");
  const [reading, setReading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);

  const addFiles = async (list: FileList | null) => {
    if (!list) return;
    setError(null);
    try {
      for (const file of [...list]) {
        setReading(`Reading ${file.name}…`);
        const text = await fileToText(file, (msg) => setReading(`${file.name}: ${msg}`));
        setFiles((f) => [...f, { name: file.name, text }]);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setReading(null);
    }
  };

  // Each file gets a header so the AI knows where one lecture ends and the next begins.
  const slidesText = [...files.map((f) => `=== ${f.name} ===\n${f.text}`), pasted.trim()].filter(Boolean).join("\n\n");

  return (
    <div className="add-class">
      <div className="row space">
        <h1>Update {data.course.code} from slides</h1>
        <button className="ghost" onClick={onDone}>
          Cancel
        </button>
      </div>
      <p className="muted small">
        Add lecture slides or notes. The AI makes the steps of the matching topics specific to what was actually taught. Your ticks, scores and homework stay.
      </p>
      {error && <p className="error">{error}</p>}

      {step === "input" && (
        <section className="card">
          <label className={`drop ${reading ? "busy" : ""}`}>
            <input type="file" multiple accept={ACCEPTED_FILES} disabled={!!reading} onChange={(e) => void addFiles(e.target.files)} />
            <span>{reading ?? "Choose slides or notes: PDF, PowerPoint (.pptx), photos or text. You can pick several."}</span>
          </label>
          {files.length > 0 && (
            <ul className="plain-list">
              {files.map((f, i) => (
                <li key={i}>
                  📄 {f.name} <span className="muted small">· {f.text.length.toLocaleString()} characters</span>
                  <button className="ghost small" onClick={() => setFiles(files.filter((_, j) => j !== i))} aria-label={`Remove ${f.name}`}>
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="muted center">or paste notes</p>
          <textarea rows={6} value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder="Paste lecture notes or an announcement here…" />
          <div className="row end">
            <span className="muted small">{slidesText.length ? `${slidesText.length.toLocaleString()} characters` : ""}</span>
            <button className="primary" disabled={slidesText.length < 50 || !!reading} onClick={() => setStep("ai")}>
              Next →
            </button>
          </div>
        </section>
      )}

      {step === "ai" && (
        <AiStep
          prompt={buildRefinePrompt(current, slidesText)}
          buttonLabel="✨ Update my plan"
          onBack={() => setStep("input")}
          onDraft={(d) => {
            setDraft(mergeRefined(current, d));
            setStep("review");
          }}
        />
      )}

      {step === "review" && draft && (
        <Review
          draft={draft}
          onChange={setDraft}
          onBack={() => setStep("ai")}
          saveLabel="Save changes"
          onSave={async () => {
            await updateCourseFromDraft(data.course.id, draft);
            onDone();
          }}
        />
      )}
    </div>
  );
}
