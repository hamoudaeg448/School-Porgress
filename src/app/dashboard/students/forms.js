"use client";

import { useActionState, useEffect, useRef } from "react";
import { addStudent, updateStudent, deleteStudent, removeStudents } from "./actions";

function ClassSelect({ classes, value, disabled }) {
  return (
    <select name="classGroupId" required defaultValue={value ?? ""} disabled={disabled}>
      <option value="" disabled>Select</option>
      {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
    </select>
  );
}

export function AddStudentForm({ classes }) {
  const [state, action, pending] = useActionState(addStudent, null);
  const ref = useRef(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);

  return (
    <details className="card">
      <summary>Add a student</summary>
      <form ref={ref} action={action} className="inline-form">
        <label>Student number<input name="studentCode" placeholder="001" maxLength={50} required /></label>
        <label>Name<input name="fullName" maxLength={191} required /></label>
        <label>Class<ClassSelect classes={classes} /></label>
        <button type="submit" disabled={pending}>{pending ? "Adding…" : "Add student"}</button>
        {state?.ok && <p role="status" className="muted">Student added.</p>}
        {state?.error && <p className="error" role="alert">{state.error}</p>}
      </form>
    </details>
  );
}

export function EditStudentForm({ student, classes, hasMarks }) {
  const [state, action, pending] = useActionState(updateStudent, null);
  return (
    <form action={action} className="inline-form">
      <input type="hidden" name="id" value={student.id} />
      <label>Student number<input name="studentCode" defaultValue={student.studentCode} maxLength={50} required /></label>
      <label>Name<input name="fullName" defaultValue={student.fullName} maxLength={191} required /></label>
      <label>
        Class
        <ClassSelect classes={classes} value={student.classGroupId} disabled={hasMarks} />
        {hasMarks && <input type="hidden" name="classGroupId" value={student.classGroupId} />}
      </label>
      <button type="submit" disabled={pending}>{pending ? "Saving…" : "Save changes"}</button>
      {hasMarks && <p className="muted small">The class cannot be changed once a student has marks.</p>}
      {state?.ok && <p role="status" className="muted">Saved.</p>}
      {state?.error && <p className="error" role="alert">{state.error}</p>}
    </form>
  );
}

export function DeleteStudentForm({ student, marks }) {
  const [state, action, pending] = useActionState(deleteStudent, null);
  return (
    <details className="edit">
      <summary>Delete this student…</summary>
      <form action={action} className="stack-form">
        <input type="hidden" name="id" value={student.id} />
        <p className="small">
          This permanently deletes {student.fullName}{marks > 0 ? ` and their ${marks} mark${marks === 1 ? "" : "s"}` : ""}. It cannot be undone.
        </p>
        <label className="check"><input type="checkbox" name="confirm" required /> I understand</label>
        <button className="danger" type="submit" disabled={pending}>{pending ? "Deleting…" : "Delete student"}</button>
        {state?.error && <p className="error" role="alert">{state.error}</p>}
      </form>
    </details>
  );
}

export function BulkRemoveForm({ classes }) {
  const [state, action, pending] = useActionState(removeStudents, null);
  const total = classes.reduce((n, c) => n + c.count, 0);
  return (
    <details className="card">
      <summary>Remove students in bulk…</summary>
      {state?.ok ? (
        <p role="status">Removed {state.students} student{state.students === 1 ? "" : "s"} and {state.results} mark{state.results === 1 ? "" : "s"}.</p>
      ) : (
        <form action={action} className="stack-form">
          <p className="small">
            This permanently deletes the chosen students and all of their marks. Quizzes left without marks are removed too. It cannot be undone, so export a backup first.
          </p>
          <label>
            Which students?
            <select name="scope" required defaultValue="">
              <option value="" disabled>Select</option>
              <option value="all">All students ({total})</option>
              {classes.map((c) => <option key={c.id} value={c.id}>Class {c.name} ({c.count})</option>)}
            </select>
          </label>
          <label>Type DELETE to confirm<input name="phrase" autoComplete="off" required /></label>
          <button className="danger" type="submit" disabled={pending}>{pending ? "Removing…" : "Remove the students"}</button>
          {state?.error && <p className="error" role="alert">{state.error}</p>}
        </form>
      )}
    </details>
  );
}
