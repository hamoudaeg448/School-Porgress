"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { normalizeNo } from "@/lib/studentSheet";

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
