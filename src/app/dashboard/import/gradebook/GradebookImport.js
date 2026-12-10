"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { previewGradebook, importGradebook } from "./actions";
import { effectiveMark, TYPES } from "@/lib/gradebookRules";

const TYPE_LABEL = { QUIZ: "Quiz", ASSIGNMENT: "Assignment", EXAM: "Exam", OTHER: "Other" };
const CHIP = { exact: ["Exact", "strong"], likely: ["Likely, check", "ontrack"], none: ["No match", "support"] };

export default function GradebookImport({ scopes, terms, subjects }) {
  const [preview, previewAction, previewing] = useActionState(previewGradebook, null);

  return (
    <>
      <section className="card">
        <h2>1. Choose the students, term, subject and file</h2>
        <form action={previewAction} className="inline-form">
          <label>
            Students
            <select name="scope" required defaultValue="">
              <option value="" disabled>Select</option>
              {scopes.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </label>
          <label>
            Term
            <select name="termId" required defaultValue="">
              <option value="" disabled>Select</option>
              {terms.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          </label>
          <label>
            Subject
            <select name="subjectId" required defaultValue="">
              <option value="" disabled>Select</option>
              {subjects.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </label>
          <label>
            Excel or Word file
            <input name="file" type="file" accept=".xlsx,.docx" required />
          </label>
          <label>
            Match students by
            <select name="matchBy" defaultValue="auto">
              <option value="auto">Student number if the file has one, otherwise name</option>
              <option value="code">Student number</option>
              <option value="name">Name</option>
            </select>
          </label>
          <label className="check">
            <input name="zeroIsAbsent" type="checkbox" defaultChecked /> A score of 0 means the student did not sit it
          </label>
          <button type="submit" disabled={previewing}>{previewing ? "Reading…" : "Preview"}</button>
          {preview?.error && <p className="error" role="alert">{preview.error}</p>}
        </form>
        <p className="muted small">
          Excel sheet or Word table: students are listed down the left (a student number column, a name column, or both), with quizzes across the top.
          Maximum marks are read from headers such as “quiz 1/50”.
          A retake score replaces the original.
        </p>
      </section>

      {preview?.rows && <Review key={preview.at} preview={preview} />}
    </>
  );
}

export function Review({ preview }) {
  const [cols, setCols] = useState(preview.columns);
  const [choices, setChoices] = useState(() => {
    const init = {};
    preview.rows.forEach((_, i) => {
      if (preview.matches[i].id) init[i] = String(preview.matches[i].id);
    });
    return init;
  });
  const [confirmed, setConfirmed] = useState(false);
  const [result, action, pending] = useActionState(importGradebook, null);

  const labelOf = new Map(preview.students.map((s) => [s.id, s.label]));
  const setCol = (index, patch) => setCols((cs) => cs.map((c) => (c.index === index ? { ...c, ...patch } : c)));

  if (result?.done) {
    return (
      <section className="card">
        <h2>Marks saved</h2>
        <p>
          Saved {result.written} marks for {result.students} students: {result.created} new assessment
          {result.created === 1 ? "" : "s"}, {result.updated} updated.
          {result.skippedRows > 0 && ` ${result.skippedRows} row${result.skippedRows === 1 ? " was" : "s were"} skipped (no student chosen).`}
        </p>
        {result.problems.length > 0 && (
          <>
            <p className="error">Not saved ({result.problems.length + result.moreProblems}):</p>
            <ul className="mark-list">
              {result.problems.map((t) => <li key={t}>{t}</li>)}
              {result.moreProblems > 0 && <li>…and {result.moreProblems} more</li>}
            </ul>
            <p className="muted small">Fix these in the Excel file and import it again. Marks already saved are not duplicated.</p>
          </>
        )}
        <p>
          <Link href="/dashboard/subjects">See the subjects</Link> · <Link href="/dashboard">Overview</Link> ·{" "}
          <a href="/dashboard/import/gradebook">Import another file</a>
        </p>
      </section>
    );
  }

  const included = cols.filter((c) => c.include);
  const colErrors = [];
  const seen = new Set();
  for (const c of included) {
    if (!c.title.trim()) colErrors.push(`Column ${c.letter} needs a name.`);
    else if (seen.has(c.title.trim().toLowerCase())) colErrors.push(`Two columns are named “${c.title}”.`);
    seen.add(c.title.trim().toLowerCase());
    if (!(c.max > 0)) colErrors.push(`“${c.title || c.letter}” needs a maximum mark.`);
  }

  const chosenCount = new Map();
  Object.values(choices).forEach((id) => id && chosenCount.set(id, (chosenCount.get(id) || 0) + 1));
  const duplicates = [...chosenCount.values()].filter((n) => n > 1).length;

  let toSave = 0;
  let notSaved = 0;
  const rowMarks = preview.rows.map((row, i) => {
    const marks = included.map((c) => effectiveMark(row.values, c, preview.zeroIsAbsent));
    if (choices[i]) {
      toSave += marks.filter((m) => m.kind === "ok").length;
      notSaved += marks.filter((m) => ["over", "invalid", "nomax"].includes(m.kind)).length;
    }
    return marks;
  });
  const skipped = preview.rows.filter((_, i) => !choices[i]).length;
  const needsConfirm = preview.matches.some((m, i) => m.status === "likely" && choices[i]);
  const ready = !pending && included.length > 0 && colErrors.length === 0 && duplicates === 0 && toSave > 0 && (!needsConfirm || confirmed);

  const payload = JSON.stringify({
    scope: preview.scope, termId: preview.termId, subjectId: preview.subjectId,
    zeroIsAbsent: preview.zeroIsAbsent, fileName: preview.fileName,
    columns: cols, rows: preview.rows, choices,
  });

  const markText = (m, c) => {
    if (m.kind === "ok") return `${m.value}/${c.max}${m.retake ? " (retake)" : ""}`;
    if (m.kind === "absent") return "not taken";
    if (m.kind === "over") return `${m.value} is above ${c.max}`;
    if (m.kind === "invalid") return `“${m.text}” not a number`;
    if (m.kind === "nomax") return "no maximum";
    return "—";
  };

  return (
    <>
      <section className="card">
        <h2>2. Check the columns</h2>
        <p>
          <strong>{preview.fileName}</strong> · sheet “{preview.sheet}” · {preview.subjectName} · {preview.termName} ·{" "}
          {preview.rows.length} students · matched by {preview.byCode ? "student number" : "name"} · {preview.retakeScores} retake score{preview.retakeScores === 1 ? "" : "s"}
        </p>
        {preview.otherSheets > 0 && (
          <p className="muted small">Only the first sheet was read. {preview.otherSheets} other sheet{preview.otherSheets === 1 ? " was" : "s were"} ignored.</p>
        )}
        {preview.warnings.map((w) => <p key={w} className="muted small">{w}</p>)}
        <div className="table-wrap flat">
          <table className="cols">
            <thead>
              <tr><th>Use</th><th>Col</th><th>Name</th><th>Maximum</th><th>Topic</th><th>Type</th><th>Weight</th><th>Date</th><th>Scores</th></tr>
            </thead>
            <tbody>
              {cols.map((c) => (
                <tr key={c.index}>
                  <td><input type="checkbox" checked={c.include} onChange={(e) => setCol(c.index, { include: e.target.checked })} aria-label={`Use ${c.title}`} /></td>
                  <td>{c.letter}{c.retakeIndex != null && <small className="muted"> +retake</small>}</td>
                  <td><input value={c.title} onChange={(e) => setCol(c.index, { title: e.target.value })} aria-label={`Name of column ${c.letter}`} /></td>
                  <td><input type="number" min="0" step="any" value={c.max ?? ""} onChange={(e) => setCol(c.index, { max: e.target.value === "" ? null : Number(e.target.value) })} aria-label={`Maximum of ${c.title}`} /></td>
                  <td><input value={c.topic} onChange={(e) => setCol(c.index, { topic: e.target.value })} aria-label={`Topic of ${c.title}`} /></td>
                  <td>
                    <select value={c.type} onChange={(e) => setCol(c.index, { type: e.target.value })} aria-label={`Type of ${c.title}`}>
                      {TYPES.map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
                    </select>
                  </td>
                  <td><input type="number" min="0" max="10" step="any" value={c.weight} onChange={(e) => setCol(c.index, { weight: Number(e.target.value) })} aria-label={`Weight of ${c.title}`} /></td>
                  <td><input type="date" value={c.date} onChange={(e) => setCol(c.index, { date: e.target.value })} aria-label={`Date of ${c.title}`} /></td>
                  <td>{c.filled === 0 ? <span className="muted">none yet</span> : c.filled}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted small">Quizzes with no date are given consecutive days from the start of the term, so their order is kept.</p>
        {colErrors.map((t) => <p key={t} className="error">{t}</p>)}
      </section>

      <section className="card">
        <h2>3. Check the students</h2>
        <p>
          {preview.rows.length - skipped} matched · {skipped} skipped · {toSave} marks to save
          {notSaved > 0 && ` · ${notSaved} marks cannot be saved (see below)`}
        </p>
        <div className="table-wrap flat preview tall">
          <table>
            <thead>
              <tr><th>{preview.byCode ? "Student in the file" : "Name in the file"}</th><th>Student</th><th>Marks</th></tr>
            </thead>
            <tbody>
              {preview.rows.map((row, i) => {
                const m = preview.matches[i];
                const [chipText, chipClass] = CHIP[m.status];
                const dup = choices[i] && chosenCount.get(choices[i]) > 1;
                const near = m.suggestions.map((id) => ({ id, label: labelOf.get(id) })).filter((x) => x.label);
                return (
                  <tr key={i}>
                    <td>
                      {preview.byCode ? `${row.code}${row.name ? ` · ${row.name}` : ""}` : row.name}
                      <br />
                      <span className={`chip ${chipClass}`}>{chipText}</span>
                      {m.note && <small className="muted"> {m.note}</small>}
                      {dup && <small className="error"> Chosen on two rows</small>}
                    </td>
                    <td>
                      {m.status === "exact" ? (
                        labelOf.get(m.id)
                      ) : (
                        <select value={choices[i] || ""} onChange={(e) => setChoices((p) => ({ ...p, [i]: e.target.value }))} aria-label={`Student for ${row.name || row.code}`}>
                          <option value="">Skip this row</option>
                          {m.id && <option value={m.id}>{labelOf.get(m.id)}</option>}
                          {near.length > 0 && (
                            <optgroup label="Closest names">
                              {near.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                            </optgroup>
                          )}
                          <optgroup label="All students">
                            {preview.students.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                          </optgroup>
                        </select>
                      )}
                    </td>
                    <td>
                      <ul className="mark-list">
                        {included.map((c, k) => {
                          const mk = rowMarks[i][k];
                          if (mk.kind === "blank") return null;
                          return (
                            <li key={c.index} className={["over", "invalid", "nomax"].includes(mk.kind) ? "error" : mk.kind === "absent" ? "muted" : ""}>
                              {c.title}: {markText(mk, c)}
                            </li>
                          );
                        })}
                      </ul>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <form action={action} className="inline-form">
          <input type="hidden" name="payload" value={payload} />
          {needsConfirm && (
            <label className="check">
              <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} /> I have checked the students marked “Likely, check”
            </label>
          )}
          <button type="submit" disabled={!ready}>{pending ? "Saving…" : `Save ${toSave} marks`}</button>
          {duplicates > 0 && <p className="error">Two rows are set to the same student. Choose “Skip” for one of them.</p>}
          {result?.error && <p className="error" role="alert">{result.error}</p>}
        </form>
      </section>
    </>
  );
}
