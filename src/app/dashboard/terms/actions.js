"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";

async function requireAdmin() {
  const session = await getSession();
  if (!session || session.role !== "ADMIN") throw new Error("Not allowed");
}
const clean = (v) => String(v || "").replace(/\s+/g, " ").trim();
const toDate = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00Z`) : null);

export async function updateTerm(_prev, formData) {
  await requireAdmin();
  const id = Number(formData.get("id"));
  const name = clean(formData.get("name"));
  const startsOn = toDate(String(formData.get("startsOn") || ""));
  const endsOn = toDate(String(formData.get("endsOn") || ""));
  if (!name || name.length > 60) return { error: "Enter a term name of up to 60 characters." };
  if (!startsOn || !endsOn || Number.isNaN(startsOn.getTime()) || Number.isNaN(endsOn.getTime())) return { error: "Enter a valid start and end date." };
  if (startsOn > endsOn) return { error: "The start date must not be after the end date." };

  const term = await db.term.findUnique({ where: { id } });
  if (!term) return { error: "That term no longer exists." };
  const others = await db.term.findMany({ where: { yearId: term.yearId, NOT: { id } }, select: { name: true } });
  if (others.some((o) => o.name.toLowerCase() === name.toLowerCase())) return { error: `Another term is already named "${name}".` };

  await db.term.update({ where: { id }, data: { name, startsOn, endsOn } });
  revalidatePath("/dashboard", "layout");
  return { ok: true, at: Date.now() };
}

export async function updateYear(_prev, formData) {
  await requireAdmin();
  const id = Number(formData.get("id"));
  const name = clean(formData.get("name"));
  if (!name || name.length > 60) return { error: "Enter a year name of up to 60 characters." };
  try {
    await db.academicYear.update({ where: { id }, data: { name } });
  } catch (e) {
    if (e.code === "P2002") return { error: `An academic year named "${name}" already exists.` };
    throw e;
  }
  revalidatePath("/dashboard", "layout");
  return { ok: true, at: Date.now() };
}
