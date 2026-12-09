"use server";

import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { revalidatePath } from "next/cache";
import { getSession, createSession } from "@/lib/auth";

export async function changePassword(_prev, formData) {
  const session = await getSession();
  if (!session) return { error: "Please sign in again." };

  const current = String(formData.get("current") || "");
  const next = String(formData.get("next") || "");
  const confirm = String(formData.get("confirm") || "");

  if (next.length < 10) return { error: "The new password must be at least 10 characters." };
  if (Buffer.byteLength(next) > 72) return { error: "The new password is too long (72 characters at most)." };
  if (next !== confirm) return { error: "The new password and its confirmation do not match." };
  if (next === current) return { error: "Choose a password different from the current one." };

  const user = await db.user.findUnique({ where: { id: Number(session.uid) } });
  if (!user || !(await bcrypt.compare(current, user.passwordHash)))
    return { error: "The current password is incorrect." };

  await db.user.update({
    where: { id: user.id },
    data: { passwordHash: await bcrypt.hash(next, 12) },
  });
  return { ok: true, at: Date.now() };
}

export async function updateProfile(_prev, formData) {
  const session = await getSession();
  if (!session) return { error: "Please sign in again." };

  const name = String(formData.get("name") || "").replace(/\s+/g, " ").trim();
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const current = String(formData.get("current") || "");
  if (!name || name.length > 191) return { error: "Enter your name (up to 191 characters)." };
  if (!/^[^@\s]+@[^@\s]+$/.test(email) || email.length > 191) return { error: "Enter a valid email address." };

  const user = await db.user.findUnique({ where: { id: Number(session.uid) } });
  if (!user || !(await bcrypt.compare(current, user.passwordHash))) return { error: "The current password is incorrect." };

  try {
    await db.user.update({ where: { id: user.id }, data: { name, email } });
  } catch (e) {
    if (e.code === "P2002") return { error: "That email address is already used." };
    throw e;
  }
  await createSession({ id: user.id, role: user.role, name });
  revalidatePath("/dashboard", "layout");
  return { ok: true, at: Date.now() };
}
