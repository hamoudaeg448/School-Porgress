import Link from "next/link";
import { db } from "@/lib/db";
import ResetForm from "./ResetForm";

export const dynamic = "force-dynamic";

export default async function ResetPage() {
  const [students, results, assessments, imports] = await Promise.all([
    db.student.count(), db.result.count(), db.assessment.count(), db.importBatch.count(),
  ]);
  return (
    <>
      <p><Link href="/dashboard/account">← Account</Link></p>
      <h1>Reset data</h1>
      <p className="muted">
        Clear imported data to start again, for example after testing. This cannot be undone, so export a backup from phpMyAdmin first.
        Your login, academic year and terms, classes, and subjects (with pass marks) are kept.
      </p>
      <dl className="stats">
        <div><dt>Students</dt><dd>{students}</dd></div>
        <div><dt>Marks</dt><dd>{results}</dd></div>
        <div><dt>Quizzes and assessments</dt><dd>{assessments}</dd></div>
        <div><dt>Imports in history</dt><dd>{imports}</dd></div>
      </dl>
      <section className="card narrow">
        <ResetForm />
      </section>
    </>
  );
}
