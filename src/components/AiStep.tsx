import { useState } from "react";
import { activeProvider, askAI, PROVIDERS } from "../lib/ai";
import { parseDraft, type Draft } from "../lib/draft";

/**
 * The "AI reads it" step, shared by Add class and Update from slides:
 *  - one click with the user's own key (any provider set in Settings), or
 *  - copy-paste: copy the prompt to any chatbot and paste its answer back.
 * Calls `onDraft` with a validated draft.
 */
export function AiStep({ prompt, onDraft, onBack, buttonLabel = "✨ Build my plan" }: { prompt: string; onDraft: (d: Draft) => void; onBack: () => void; buttonLabel?: string }) {
  const provider = activeProvider();
  const name = provider ? PROVIDERS[provider].name.split(" (")[0] : "";
  const [error, setError] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [copied, setCopied] = useState(false);
  const [asking, setAsking] = useState(false);
  const [askStatus, setAskStatus] = useState<string | null>(null);

  const copyPrompt = async () => {
    await navigator.clipboard.writeText(prompt);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const runAI = async () => {
    setError(null);
    setAskStatus(null);
    setAsking(true);
    try {
      const answer = await askAI(prompt, setAskStatus);
      const result = parseDraft(answer);
      if (!result.ok) throw new Error(`${name}'s answer had a problem: ${result.error} Try again, or use copy-paste below.`);
      onDraft(result.draft);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setAsking(false);
      setAskStatus(null);
    }
  };

  const checkReply = () => {
    const result = parseDraft(reply);
    if (!result.ok) return setError(result.error);
    setError(null);
    onDraft(result.draft);
  };

  return (
    <>
      {error && <p className="error">{error}</p>}
      {provider && (
        <section className="card">
          <h3>Let {name} read it</h3>
          <p className="muted small">Uses your {name} key from Settings. Usually takes 10–60 seconds.</p>
          <button className="primary big" disabled={asking} onClick={() => void runAI()}>
            {asking ? "Reading…" : buttonLabel}
          </button>
          {askStatus && <p className="muted small">{askStatus}</p>}
        </section>
      )}

      <section className={`card ${provider ? "secondary" : ""}`}>
        <h3>{provider ? "Or do it by hand (copy-paste)" : "Let a free chatbot read it"}</h3>
        <p className="muted small">The app writes the message for you. You carry it to a chatbot and bring the answer back.</p>
        <ol className="howto">
          <li>
            <button className="primary" onClick={() => void copyPrompt()}>
              {copied ? "✓ Copied" : "Copy prompt"}
            </button>
            <div className="muted small">This copies the instructions and your text as one message.</div>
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
        {!provider && (
          <p className="muted small">
            Tip: add your own AI key in <a href="#/settings">Settings</a> (Gemini has a free one) and this becomes one click.
          </p>
        )}
        <details>
          <summary className="muted small">See the prompt</summary>
          <pre className="prompt-preview">{prompt}</pre>
        </details>
        <textarea rows={10} value={reply} onChange={(e) => setReply(e.target.value)} placeholder='Paste the AI answer here (it starts with {"course": …)' />
        <div className="row space">
          <button className="ghost" onClick={onBack}>
            ← Back
          </button>
          <button className="primary" disabled={!reply.trim()} onClick={checkReply}>
            Check answer →
          </button>
        </div>
      </section>
    </>
  );
}
