import { useState } from "react";
import { gradedTypes, type Draft, type DraftGraded, type DraftTopic } from "../lib/draft";
import type { Size } from "../lib/db";
import { labelFor } from "../lib/priority";

/** "1-3, 5" → [1,2,3,5] and back. Used to edit which topics an exam covers. */
export function parseRanges(s: string): number[] {
  const out = new Set<number>();
  for (const part of s.split(",")) {
    const m = part.trim().match(/^(\d+)\s*(?:-\s*(\d+))?$/);
    if (!m) continue;
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    for (let i = Math.min(a, b); i <= Math.max(a, b); i++) out.add(i);
  }
  return [...out].sort((x, y) => x - y);
}

export function formatRanges(nums: number[]): string {
  const sorted = [...new Set(nums)].sort((a, b) => a - b);
  const parts: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
    parts.push(j > i ? `${sorted[i]}-${sorted[j]}` : `${sorted[i]}`);
    i = j;
  }
  return parts.join(", ");
}

const SIZES: Size[] = ["small", "medium", "big"];

export function Review({
  draft,
  onChange,
  onBack,
  onSave,
  saveLabel = "Looks good, save class",
  backLabel = "← Back",
}: {
  draft: Draft;
  onChange: (d: Draft) => void;
  onBack: () => void;
  onSave: () => Promise<void>;
  saveLabel?: string;
  backLabel?: string;
}) {
  const [tab, setTab] = useState<"topics" | "graded">("topics");
  const [saving, setSaving] = useState(false);

  const setTopic = (i: number, t: Partial<DraftTopic>) => onChange({ ...draft, topics: draft.topics.map((x, j) => (j === i ? { ...x, ...t } : x)) });
  const setGraded = (i: number, g: Partial<DraftGraded>) => onChange({ ...draft, graded: draft.graded.map((x, j) => (j === i ? { ...x, ...g } : x)) });
  const removeTopic = (i: number) =>
    onChange({
      ...draft,
      topics: draft.topics.filter((_, j) => j !== i),
      // keep exam coverage pointing at the right topics after removal
      graded: draft.graded.map((g) => ({ ...g, covers: g.covers.filter((n) => n !== i + 1).map((n) => (n > i + 1 ? n - 1 : n)) })),
    });

  const lowCount = draft.topics.filter((t) => t.confidence === "low").length + draft.graded.filter((g) => g.confidence === "low").length;
  const totalWeight = draft.graded.reduce((s, g) => s + (g.weight ?? 0), 0);

  return (
    <section className="review">
      <div className="card">
        <div className="row">
          <label className="grow">
            Code
            <input value={draft.course.code} onChange={(e) => onChange({ ...draft, course: { ...draft.course, code: e.target.value } })} />
          </label>
          <label className="grow2">
            Title
            <input value={draft.course.title} onChange={(e) => onChange({ ...draft, course: { ...draft.course, title: e.target.value } })} />
          </label>
        </div>
        {(draft.warnings.length > 0 || lowCount > 0) && (
          <div className="warnings">
            {lowCount > 0 && <p>⚠️ {lowCount} item(s) are guesses (marked in yellow). Give them a quick look.</p>}
            {draft.warnings.map((w, i) => (
              <p key={i}>⚠️ {w}</p>
            ))}
          </div>
        )}
      </div>

      <div className="tabs">
        <button className={tab === "topics" ? "on" : ""} onClick={() => setTab("topics")}>
          Topics ({draft.topics.length})
        </button>
        <button className={tab === "graded" ? "on" : ""} onClick={() => setTab("graded")}>
          Graded work ({draft.graded.length})
        </button>
      </div>

      {tab === "topics" && (
        <ol className="review-list">
          {draft.topics.map((t, i) => (
            <li key={i} className={`card ${t.confidence === "low" ? "low" : ""}`}>
              <div className="row">
                <span className="num">{i + 1}</span>
                <input className="grow title-input" value={t.title} onChange={(e) => setTopic(i, { title: e.target.value })} />
                <select value={t.size} onChange={(e) => setTopic(i, { size: e.target.value as Size })} aria-label="Size">
                  {SIZES.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
                <button className="ghost icon" onClick={() => removeTopic(i)} title="Remove topic">
                  ✕
                </button>
              </div>
              <div className="row wrap small">
                <label>
                  Week
                  <input
                    type="number"
                    min={1}
                    className="narrow"
                    value={t.week_start ?? ""}
                    onChange={(e) => {
                      const w = e.target.value ? Number(e.target.value) : null;
                      setTopic(i, { week_start: w, week_end: w && t.week_end && t.week_end >= w ? t.week_end : w });
                    }}
                  />
                </label>
                <label>
                  to week
                  <input
                    type="number"
                    min={1}
                    className="narrow"
                    value={t.week_end ?? ""}
                    onChange={(e) => setTopic(i, { week_end: e.target.value ? Number(e.target.value) : null })}
                  />
                </label>
                {t.source && <span className="muted grow">from: "{t.source}"</span>}
              </div>
              <label className="small">
                Steps (one per line)
                <textarea
                  rows={Math.max(2, t.actions.length)}
                  value={t.actions.join("\n")}
                  onChange={(e) => setTopic(i, { actions: e.target.value.split("\n") })}
                />
              </label>
            </li>
          ))}
        </ol>
      )}
      {tab === "topics" && (
        <button
          className="ghost"
          onClick={() =>
            onChange({
              ...draft,
              topics: [...draft.topics, { title: "New topic", week_start: null, week_end: null, size: "medium", actions: [], source: "", confidence: "high" }],
            })
          }
        >
          + Add topic
        </button>
      )}

      {tab === "graded" && (
        <>
          <p className="muted small">
            Weights add up to {Math.round(totalWeight * 10) / 10}%. Leave a date empty if you don't know it yet; you can add it later.
          </p>
          <ol className="review-list">
            {draft.graded.map((g, i) => (
              <li key={i} className={`card ${g.confidence === "low" ? "low" : ""}`}>
                <div className="row wrap">
                  <select value={g.type} onChange={(e) => setGraded(i, { type: e.target.value as DraftGraded["type"] })} aria-label="Type">
                    {gradedTypes.map((t) => (
                      <option key={t} value={t}>
                        {labelFor(t)}
                      </option>
                    ))}
                  </select>
                  <input className="grow title-input" value={g.title} onChange={(e) => setGraded(i, { title: e.target.value })} />
                  <button className="ghost icon" onClick={() => onChange({ ...draft, graded: draft.graded.filter((_, j) => j !== i) })} title="Remove">
                    ✕
                  </button>
                </div>
                <div className="row wrap small">
                  <label>
                    Date
                    <input type="date" value={g.date ?? ""} onChange={(e) => setGraded(i, { date: e.target.value || null })} />
                  </label>
                  <label>
                    Week
                    <input type="number" min={1} className="narrow" value={g.week ?? ""} onChange={(e) => setGraded(i, { week: e.target.value ? Number(e.target.value) : null })} />
                  </label>
                  <label>
                    Weight %
                    <input type="number" min={0} max={100} step="any" className="narrow" value={g.weight ?? ""} onChange={(e) => setGraded(i, { weight: e.target.value ? Number(e.target.value) : null })} />
                  </label>
                  <label className="grow">
                    Covers topics
                    <CoversInput value={g.covers} onChange={(covers) => setGraded(i, { covers })} />
                  </label>
                </div>
              </li>
            ))}
          </ol>
          <button
            className="ghost"
            onClick={() =>
              onChange({
                ...draft,
                graded: [...draft.graded, { type: "homework", title: "New item", date: null, week: null, weight: null, covers: [], size: "medium", source: "", confidence: "high" }],
              })
            }
          >
            + Add graded item
          </button>
        </>
      )}

      <div className="row space sticky-actions">
        <button className="ghost" onClick={onBack}>
          {backLabel}
        </button>
        <button
          className="primary"
          disabled={saving}
          onClick={async () => {
            setSaving(true);
            await onSave();
          }}
        >
          {saving ? "Saving…" : saveLabel}
        </button>
      </div>
    </section>
  );
}

/** Text box for "1-5, 7" that only commits on blur, so typing a "-" doesn't get eaten. */
function CoversInput({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  const [text, setText] = useState(formatRanges(value));
  return <input value={text} placeholder="e.g. 1-7" onChange={(e) => setText(e.target.value)} onBlur={() => onChange(parseRanges(text))} />;
}
