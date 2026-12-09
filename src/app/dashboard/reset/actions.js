"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";

// Keeps the admin account, academic year and terms, classes, and subjects (with their pass marks).
export async function resetData(_prev, formData) {
  const session = await getSession();
  if (!session || session.role !== "ADMIN") throw new Error("Not allowed");

  const mode = String(formData.get("mode") || "");
  if (!["marks", "all"].includes(mode)) return { error: "Choose what to reset." };
  if (formData.get("phrase") !== "RESET") return { error: "Type RESET in capital letters to confirm." };

  const ops = [db.result.deleteMany({}), db.assessment.deleteMany({})];
  if (mode === "all") ops.push(db.student.deleteMany({}), db.importBatch.deleteMany({}));
  else ops.push(db.importBatch.deleteMany({ where: { students: { none: {} } } }));

  const res = await db.$transaction(ops);
  revalidatePath("/dashboard", "layout");
  return { ok: true, mode, results: res[0].count, assessments: res[1].count, students: mode === "all" ? res[2].count : 0 };
}
