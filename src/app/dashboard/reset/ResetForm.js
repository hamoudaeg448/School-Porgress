"use client";

import { useActionState } from "react";
import { resetData } from "./actions";

export default function ResetForm() {
  const [state, action, pending] = useActionState(resetData, null);

  if (state?.ok) {
    return (
      <section className="card">
        <h2>Reset complete</h2>
        <p>
          Deleted {state.results} marks and {state.assessments} quizzes and assessments
          {state.mode === "all" ? `, and ${state.students} students` : ""}.
        </p>
        <p><a href="/dashboard">Back to the overview</a></p>
      </section>
    );
  }

  return (
    <form action={action} className="stack-form">
      <fieldset className="choice">
        <legend>What should be deleted?</legend>
        <label className="check"><input type="radio" name="mode" value="marks" required /> Marks only: all marks, quizzes and assessments. Students stay.</label>
        <label className="check"><input type="radio" name="mode" value="all" /> Everything: all students, marks, quizzes and the import history.</label>
      </fieldset>
      <label>
        Type RESET to confirm
        <input name="phrase" autoComplete="off" required />
      </label>
      <button className="danger" type="submit" disabled={pending}>{pending ? "Deleting…" : "Delete the data"}</button>
      {state?.error && <p className="error" role="alert">{state.error}</p>}
    </form>
  );
}
