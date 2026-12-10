"use client";

import { useActionState } from "react";
import { updateTerm, updateYear } from "./actions";

export function TermForm({ term }) {
  const [state, action, pending] = useActionState(updateTerm, null);
  return (
    <form action={action} className="inline-form term-row">
      <input type="hidden" name="id" value={term.id} />
      <label>Term {term.number}<input name="name" defaultValue={term.name} maxLength={60} required /></label>
      <label>Starts<input name="startsOn" type="date" defaultValue={term.startsOn} required /></label>
      <label>Ends<input name="endsOn" type="date" defaultValue={term.endsOn} required /></label>
      <button type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</button>
      {state?.ok && <p role="status" className="muted">Saved.</p>}
      {state?.error && <p className="error" role="alert">{state.error}</p>}
    </form>
  );
}

export function YearForm({ year }) {
  const [state, action, pending] = useActionState(updateYear, null);
  return (
    <form action={action} className="inline-form">
      <input type="hidden" name="id" value={year.id} />
      <label>Academic year name<input name="name" defaultValue={year.name} maxLength={60} required /></label>
      <button type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</button>
      {state?.ok && <p role="status" className="muted">Saved.</p>}
      {state?.error && <p className="error" role="alert">{state.error}</p>}
    </form>
  );
}
