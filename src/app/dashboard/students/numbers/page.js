import Link from "next/link";
import { db } from "@/lib/db";
import NumbersForm from "./NumbersForm";

export const dynamic = "force-dynamic";

export default async function NumbersPage({ searchParams }) {
  const sp = await searchParams;
  const classId = Number(sp?.class) || null;
  const cls = classId ? await db.classGroup.findUnique({ where: { id: classId } }) : null;
  const students = cls
    ? await db.student.findMany({ where: { classGroupId: cls.id }, orderBy: [{ studentCode: "asc" }], select: { id: true, fullName: true, studentCode: true } })
    : [];

  return (
    <>
      <p><Link href="/dashboard/students">← All students</Link></p>
      <h1>Edit student numbers{cls ? `: ${cls.name}` : ""}</h1>
      {!cls ? (
        <section className="empty"><h2>Choose a class</h2><p>Open this page from the Students page.</p></section>
      ) : (
        <>
          <p className="muted">
            Numbers must be different within the class. Plain numbers are tidied to three digits (5 becomes 005). Imports match students by these numbers.
          </p>
          <NumbersForm key={students.map((s) => s.studentCode).join("|")} classGroupId={cls.id} students={students} />
        </>
      )}
    </>
  );
}
