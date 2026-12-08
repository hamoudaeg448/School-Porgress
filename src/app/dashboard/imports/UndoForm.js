"use client";

import { useActionState } from "react";
import { undoImport } from "./actions";

export default function UndoForm({ id, kind }) {
  const [state, action, pending] = useActionState(undoImport, null);
  return (
    <details className="edit">
      <summary>Undo…</summary>
      <form action={action} className="stack-form">
        <input type="hidden" name="id" value={id} />
        <p className="small muted">
          {kind === "students"
            ? "This removes the students added by this import. It is blocked if any of them already has marks."
            : "This removes the marks this import added or changed, and any quiz left with no marks. If it replaced earlier marks, import the earlier file again to restore them."}
        </p>
        <button className="danger" type="submit" disabled={pending}>{pending ? "Undoing…" : "Yes, undo this import"}</button>
        {state?.error && <p className="error" role="alert">{state.error}</p>}
      </form>
    </details>
  );
}
