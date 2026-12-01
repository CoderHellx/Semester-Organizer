import { useState } from "react";
import { fileToText } from "../lib/extract";
import { buildPrompt } from "../lib/prompt";
import { parseDraft, type Draft } from "../lib/draft";
import { saveDraft } from "../lib/store";
import type { Semester } from "../lib/db";
import { askGemini, getGeminiKey } from "../lib/gemini";
import { Review } from "./Review";

type Step = "input" | "ai" | "review";

export function AddClass({ semester, onDone, onCancel }: { semester: Semester; onDone: (courseId: string) => void; onCancel: () => void }) {
  const [step, setStep] = useState<Step>("input");
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [copied, setCopied] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setReading(true);
    try {
      setText(await fileToText(file));
      setFileName(file.name);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setReading(false);
    }
  };

  const prompt = buildPrompt(text, { semesterName: semester.name, startDate: semester.startDate });
  const copyPrompt = async () => {
    await navigator.clipboard.writeText(prompt);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const geminiKey = getGeminiKey();
  const [asking, setAsking] = useState(false);
  const [askStatus, setAskStatus] = useState<string | null>(null);
  const runGemini = async () => {
    if (!geminiKey) return;
    setError(null);
    setAskStatus(null);
    setAsking(true);
    try {
      const answer = await askGemini(prompt, geminiKey, setAskStatus);
      const result = parseDraft(answer);
      if (!result.ok) throw new Error(`Gemini's answer had a problem: ${result.error} Try again, or use copy-paste below.`);
      setDraft(result.draft);
      setStep("review");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setAsking(false);
      setAskStatus(null);
    }
  };

  const checkReply = () => {
    const result = parseDraft(reply);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError(null);
    setDraft(result.draft);
    setStep("review");
  };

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
          <label className="drop">
            <input type="file" accept=".pdf,.htm,.html,.txt,.md" onChange={(e) => void onFile(e.target.files?.[0])} />
            <span>{reading ? "Reading…" : fileName ? `📄 ${fileName}` : "Choose a syllabus file (PDF, saved web page, or text)"}</span>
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
            <button className="primary" disabled={text.trim().length < 50} onClick={() => setStep("ai")}>
              Next →
            </button>
          </div>
        </section>
      )}

      {step === "ai" && geminiKey && (
        <section className="card">
          <h3>Let Gemini read it</h3>
          <p className="muted small">Uses the Gemini key from Settings. Takes about 10–40 seconds.</p>
          <button className="primary big" disabled={asking} onClick={() => void runGemini()}>
            {asking ? "Reading the syllabus…" : "✨ Build my plan"}
          </button>
          {askStatus && <p className="muted small">{askStatus}</p>}
        </section>
      )}

      {step === "ai" && (
        <section className={`card ${geminiKey ? "secondary" : ""}`}>
          <h3>{geminiKey ? "Or do it by hand (copy-paste)" : "Let a free chatbot read it"}</h3>
          <p className="muted small">
            The app writes the message for you. You carry it to a chatbot and bring the answer back.
          </p>
          <ol className="howto">
            <li>
              <button className="primary" onClick={() => void copyPrompt()}>
                {copied ? "✓ Copied" : "Copy prompt"}
              </button>
              <div className="muted small">This copies instructions + your syllabus as one message.</div>
            </li>
            <li>
              Open{" "}
              <a href="https://gemini.google.com" target="_blank" rel="noreferrer">
                Gemini
              </a>
              ,{" "}
              <a href="https://chatgpt.com" target="_blank" rel="noreferrer">
                ChatGPT
              </a>{" "}
              or{" "}
              <a href="https://claude.ai" target="_blank" rel="noreferrer">
                Claude
              </a>
              , paste it (Ctrl+V) and send.
            </li>
            <li>
              It answers with code-looking text starting with <code>{'{"course"'}</code>. Copy the whole answer and paste it in the box below.
            </li>
          </ol>
          {!geminiKey && (
            <p className="muted small">
              Tip: add a free Gemini key in <a href="#/settings">Settings</a> and this becomes one click.
            </p>
          )}
          <details>
            <summary className="muted small">See the prompt</summary>
            <pre className="prompt-preview">{prompt}</pre>
          </details>
          <textarea rows={10} value={reply} onChange={(e) => setReply(e.target.value)} placeholder='Paste the AI answer here (it starts with {"course": …)' />
          <div className="row space">
            <button className="ghost" onClick={() => setStep("input")}>
              ← Back
            </button>
            <button className="primary" disabled={!reply.trim()} onClick={checkReply}>
              Check answer →
            </button>
          </div>
        </section>
      )}

      {step === "review" && draft && (
        <Review
          draft={draft}
          onChange={setDraft}
          onBack={() => setStep("ai")}
          onSave={async () => {
            const id = await saveDraft(draft, semester.id);
            onDone(id);
          }}
        />
      )}
    </div>
  );
}
