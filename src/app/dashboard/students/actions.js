"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { normalizeNo } from "@/lib/studentSheet";
import { planRenumber } from "@/lib/renumber";

async function requireAdmin() {
  const session = await getSession();
  if (!session || session.role !== "ADMIN") throw new Error("Not allowed");
}

function read(formData) {
  const name = String(formData.get("fullName") || "").replace(/\s+/g, " ").trim();
  const code = normalizeNo(String(formData.get("studentCode") || "").trim());
  const classGroupId = Number(formData.get("classGroupId"));
  if (!name || name.length > 191) return { error: "Enter the student's name (up to 191 characters)." };
  if (!code || code.length > 50) return { error: "Enter a student number." };
  if (!Number.isInteger(classGroupId) || classGroupId <= 0) return { error: "Choose a class." };
  return { name, code, classGroupId };
}

const refresh = () => revalidatePath("/dashboard", "layout");

export async function addStudent(_prev, formData) {
  await requireAdmin();
  const d = read(formData);
  if (d.error) return { error: d.error };
  if (!(await db.classGroup.findUnique({ where: { id: d.classGroupId } }))) return { error: "That class no longer exists." };

  try {
    await db.student.create({ data: { studentCode: d.code, fullName: d.name, classGroupId: d.classGroupId } });
  } catch (e) {
    if (e.code === "P2002") return { error: `Number ${d.code} is already used in that class.` };
    throw e;
  }
  refresh();
  return { ok: true, at: Date.now() };
}

export async function updateStudent(_prev, formData) {
  await requireAdmin();
  const id = Number(formData.get("id"));
  const d = read(formData);
  if (d.error) return { error: d.error };

  const current = await db.student.findUnique({ where: { id }, include: { _count: { select: { results: true } } } });
  if (!current) return { error: "That student no longer exists." };
  if (current.classGroupId !== d.classGroupId && current._count.results > 0)
    return { error: "A student who already has marks cannot be moved to another class." };

  try {
    await db.student.update({ where: { id }, data: { studentCode: d.code, fullName: d.name, classGroupId: d.classGroupId } });
  } catch (e) {
    if (e.code === "P2002") return { error: `Number ${d.code} is already used in that class.` };
    throw e;
  }
  refresh();
  return { ok: true, at: Date.now() };
}

export async function deleteStudent(_prev, formData) {
  await requireAdmin();
  const id = Number(formData.get("id"));
  if (formData.get("confirm") !== "on") return { error: "Tick the box to confirm." };

  await db.$transaction([db.result.deleteMany({ where: { studentId: id } }), db.student.delete({ where: { id } })]);
  refresh();
  redirect("/dashboard/students");
}

// Edit every student number of one class at once. Swaps (001 <-> 002) work because the changed
// students are first parked on temporary numbers inside the same transaction.
export async function saveNumbers(_prev, formData) {
  await requireAdmin();
  const classGroupId = Number(formData.get("classGroupId"));
  const students = await db.student.findMany({ where: { classGroupId }, select: { id: true, fullName: true, studentCode: true } });
  if (students.length === 0) return { error: "That class has no students." };

  const { errors, updates } = planRenumber(
    students.map((s) => ({ id: s.id, name: s.fullName, current: s.studentCode, input: formData.get(`code_${s.id}`) }))
  );
  if (errors.length) return { error: errors.slice(0, 5).join(" ") };
  if (updates.length === 0) return { error: "No numbers were changed." };

  await db.$transaction([
    ...updates.map((u) => db.student.update({ where: { id: u.id }, data: { studentCode: `~${u.id}` } })),
    ...updates.map((u) => db.student.update({ where: { id: u.id }, data: { studentCode: u.code } })),
  ]);
  revalidatePath("/dashboard", "layout");
  return { ok: true, changed: updates.length, at: Date.now() };
}

// Remove every student, or every student of one class, together with their marks.
export async function removeStudents(_prev, formData) {
  await requireAdmin();
  const scope = String(formData.get("scope") || "");
  if (formData.get("phrase") !== "DELETE") return { error: "Type DELETE in capital letters to confirm." };

  let studentWhere = {};
  let resultWhere = {};
  if (scope !== "all") {
    const id = Number(scope);
    if (!Number.isInteger(id) || id <= 0) return { error: "Choose which students to remove." };
    studentWhere = { classGroupId: id };
    resultWhere = { student: { classGroupId: id } };
  }
  const [results, students] = await db.$transaction([
    db.result.deleteMany({ where: resultWhere }),
    db.student.deleteMany({ where: studentWhere }),
  ]);
  // Quizzes left without any marks are removed as well.
  await db.assessment.deleteMany({ where: { results: { none: {} } } });
  revalidatePath("/dashboard", "layout");
  return { ok: true, students: students.count, results: results.count, at: Date.now() };
}
