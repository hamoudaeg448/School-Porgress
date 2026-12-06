"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";

export async function updateSubject(_prev, formData) {
  const session = await getSession();
  if (!session || session.role !== "ADMIN") throw new Error("Not allowed");

  const id = Number(formData.get("id"));
  const name = String(formData.get("name") || "").replace(/\s+/g, " ").trim();
  const passMark = Number(formData.get("passMark"));
  if (!name || name.length > 60) return { error: "Enter a subject name of up to 60 characters." };
  if (!Number.isFinite(passMark) || passMark < 0 || passMark > 100) return { error: "The pass mark must be between 0 and 100." };

  try {
    await db.subject.update({ where: { id }, data: { name, passMark } });
  } catch (e) {
    if (e.code === "P2002") return { error: `A subject named "${name}" already exists.` };
    throw e;
  }
  revalidatePath("/dashboard", "layout");
  return { ok: true, at: Date.now() };
}
