"use client";

import { useActionState } from "react";
import { saveNumbers } from "../actions";

export default function NumbersForm({ classGroupId, students }) {
  const [state, action, pending] = useActionState(saveNumbers, null);
  return (
    <form action={action} className="stack-form">
      <input type="hidden" name="classGroupId" value={classGroupId} />
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Student</th><th>Number</th></tr>
          </thead>
          <tbody>
            {students.map((s) => (
              <tr key={s.id}>
                <td>{s.fullName}</td>
                <td><input name={`code_${s.id}`} defaultValue={s.studentCode} maxLength={50} aria-label={`Number for ${s.fullName}`} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="submit" disabled={pending}>{pending ? "Saving…" : "Save numbers"}</button>
      {state?.ok && <p role="status">Saved. {state.changed} number{state.changed === 1 ? "" : "s"} changed.</p>}
      {state?.error && <p className="error" role="alert">{state.error}</p>}
    </form>
  );
}
