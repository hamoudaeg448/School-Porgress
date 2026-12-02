import Link from "next/link";
import { db } from "@/lib/db";
import { getCurrentYear } from "@/lib/year";
import GradebookImport from "./GradebookImport";

export const dynamic = "force-dynamic";

export default async function ImportGradebookPage() {
  const year = await getCurrentYear();
  const [classes, terms, subjects, students] = year
    ? await Promise.all([
        db.classGroup.findMany({ where: { yearId: year.id }, orderBy: [{ gradeLevel: "asc" }, { name: "asc" }] }),
        db.term.findMany({ where: { yearId: year.id }, orderBy: { number: "asc" } }),
        db.subject.findMany({ orderBy: { name: "asc" } }),
        db.student.count({ where: { classGroup: { yearId: year.id } } }),
      ])
    : [[], [], [], 0];

  const scopes = [];
  for (const level of [...new Set(classes.map((c) => c.gradeLevel))]) {
    scopes.push({ value: `grade:${level}`, label: `All Grade ${level} classes` });
    classes.filter((c) => c.gradeLevel === level).forEach((c) => scopes.push({ value: `class:${c.id}`, label: `Class ${c.name}` }));
  }

  return (
    <>
      <h1>Import quizzes</h1>
      <p className="muted">Import a teacher&apos;s gradebook from Excel: quizzes, assessments and retakes. Nothing is saved until you confirm.</p>
      {students === 0 ? (
        <section className="empty">
          <h2>Import the student list first</h2>
          <p>Marks are matched to students by name. <Link href="/dashboard/import/students">Import students</Link>.</p>
        </section>
      ) : (
        <GradebookImport
          scopes={scopes}
          terms={terms.map((t) => ({ id: t.id, label: t.name }))}
          subjects={subjects.map((s) => ({ id: s.id, label: s.name }))}
        />
      )}
    </>
  );
}
