"use client";

import { useActionState } from "react";
import { updateProfile } from "./actions";

export default function ProfileForm({ user }) {
  const [state, action, pending] = useActionState(updateProfile, null);
  return (
    <form action={action} className="stack-form">
      <label>Name<input name="name" defaultValue={user.name} maxLength={191} required /></label>
      <label>Email<input name="email" type="email" defaultValue={user.email} maxLength={191} required autoComplete="username" /></label>
      <label>Current password (to confirm)<input name="current" type="password" autoComplete="current-password" required /></label>
      <button type="submit" disabled={pending}>{pending ? "Saving…" : "Save details"}</button>
      {state?.ok && <p role="status">Details saved.</p>}
      {state?.error && <p className="error" role="alert">{state.error}</p>}
    </form>
  );
}
