"use client";

import { useActionState } from "react";
import { updateSubject } from "./actions";

export default function SubjectEditForm({ subject }) {
  const [state, action, pending] = useActionState(updateSubject, null);
  return (
    <details className="edit">
      <summary>Edit</summary>
      <form action={action} className="inline-form">
        <input type="hidden" name="id" value={subject.id} />
        <label>
          Name
          <input name="name" defaultValue={subject.name} maxLength={60} required />
        </label>
        <label>
          Pass mark (%)
          <input name="passMark" type="number" min="0" max="100" step="any" defaultValue={subject.passMark} required />
        </label>
        <button type="submit" disabled={pending}>Save</button>
        {state?.ok && <p role="status" className="muted">Saved.</p>}
        {state?.error && <p className="error" role="alert">{state.error}</p>}
      </form>
    </details>
  );
}
