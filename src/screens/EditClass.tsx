import { useState } from "react";
import type { CourseData } from "../lib/priority";
import { courseToDraft, updateCourseFromDraft } from "../lib/store";
import { Review } from "./Review";

/** Edit a saved class with the same screen used to check the AI's draft. Ticks are kept. */
export function EditClass({ data, onDone }: { data: CourseData; onDone: () => void }) {
  // Copy the saved class into local state once; edits only hit the database on save.
  const [draft, setDraft] = useState(() => courseToDraft(data));

  return (
    <div className="add-class">
      <h1>Edit {data.course.code}</h1>
      <p className="muted small">Change anything the AI (or you) got wrong. Steps you've already ticked stay ticked if you don't change their text.</p>
      <Review
        draft={draft}
        onChange={setDraft}
        onBack={onDone}
        backLabel="Cancel"
        saveLabel="Save changes"
        onSave={async () => {
          await updateCourseFromDraft(data.course.id, draft);
          onDone();
        }}
      />
    </div>
  );
}
