import { db } from "./db";
import { getCurrentYear } from "./year";
import { matchAll, matchByCode } from "./names";

export const labelOf = (s) => ({ id: s.id, label: `${s.fullName} (${s.classGroup.name} · ${s.studentCode})` });

// scope: "class:12" (one class) or "grade:10" (every class of that grade).
export async function loadScope(scope) {
  const year = await getCurrentYear();
  if (!year) throw new Error("No academic year exists.");
  const [kind, val] = String(scope).split(":");
  const v = Number(val);
  if (!["class", "grade"].includes(kind) || !Number.isInteger(v)) throw new Error("Choose which students the file is for.");
  const classWhere = kind === "class" ? { id: v, yearId: year.id } : { gradeLevel: v, yearId: year.id };
  const students = await db.student.findMany({
    where: { classGroup: classWhere },
    include: { classGroup: { select: { name: true } } },
    orderBy: { fullName: "asc" },
  });
  return { year, classWhere, students };
}

export async function matchRows(scope, rows, byCode) {
  const { students } = await loadScope(scope);
  const matches = byCode
    ? matchByCode(rows.map((r) => ({ code: r.code, name: r.name })), students)
    : matchAll(rows.map((r) => ({ name: r.name })), students);
  return { students: students.map(labelOf), matches };
}
