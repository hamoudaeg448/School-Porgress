"use client";

import { useActionState, useEffect, useRef } from "react";
import { addSubject, deleteSubject } from "./actions";

export function AddSubjectForm() {
  const [state, action, pending] = useActionState(addSubject, null);
  const ref = useRef(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);

  return (
    <details className="card">
      <summary>Add a subject</summary>
      <form ref={ref} action={action} className="inline-form">
        <label>Name<input name="name" maxLength={60} required /></label>
        <label>Pass mark (%)<input name="passMark" type="number" min="0" max="100" step="any" defaultValue="50" required /></label>
        <button type="submit" disabled={pending}>{pending ? "Adding…" : "Add subject"}</button>
        {state?.ok && <p role="status" className="muted">Subject added.</p>}
        {state?.error && <p className="error" role="alert">{state.error}</p>}
      </form>
    </details>
  );
}

export function DeleteSubjectForm({ subject }) {
  const [state, action, pending] = useActionState(deleteSubject, null);
  const { assessments, marks } = subject;
  return (
    <details className="edit">
      <summary>Delete…</summary>
      <form action={action} className="stack-form">
        <input type="hidden" name="id" value={subject.id} />
        <p className="small">
          {assessments > 0
            ? `This also deletes its ${assessments} quiz${assessments === 1 ? "" : "zes"} and assessment${assessments === 1 ? "" : "s"} and about ${marks} mark${marks === 1 ? "" : "s"}.`
            : "This subject has no results."}{" "}
          It cannot be undone.
        </p>
        <label className="check"><input type="checkbox" name="confirm" required /> I understand</label>
        <button className="danger" type="submit" disabled={pending}>{pending ? "Deleting…" : `Delete ${subject.name}`}</button>
        {state?.error && <p className="error" role="alert">{state.error}</p>}
      </form>
    </details>
  );
}
