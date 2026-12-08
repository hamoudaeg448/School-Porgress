"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";

export async function undoImport(_prev, formData) {
  const session = await getSession();
  if (!session || session.role !== "ADMIN") throw new Error("Not allowed");

  const id = Number(formData.get("id"));
  const batch = await db.importBatch.findUnique({
    where: { id },
    include: { _count: { select: { results: true, students: true } } },
  });
  if (!batch || batch.status !== "COMPLETED") return { error: "This import cannot be undone." };

  try {
    await db.$transaction(
      async (tx) => {
        if (batch._count.students > 0) {
          const withMarks = await tx.student.count({ where: { importBatchId: id, results: { some: {} } } });
          if (withMarks > 0) throw new Error("HAS_MARKS");
          await tx.student.deleteMany({ where: { importBatchId: id } });
        }
        if (batch._count.results > 0) {
          const touched = await tx.result.findMany({
            where: { importBatchId: id },
            select: { assessmentId: true },
            distinct: ["assessmentId"],
          });
          await tx.result.deleteMany({ where: { importBatchId: id } });
          // Quizzes left with no marks at all are removed too.
          const empty = await tx.assessment.findMany({
            where: { id: { in: touched.map((t) => t.assessmentId) }, results: { none: {} } },
            select: { id: true },
          });
          if (empty.length) await tx.assessment.deleteMany({ where: { id: { in: empty.map((e) => e.id) } } });
        }
        await tx.importBatch.update({ where: { id }, data: { status: "UNDONE" } });
      },
      { timeout: 60000, maxWait: 10000 }
    );
  } catch (e) {
    if (e?.message === "HAS_MARKS") return { error: "Some of these students already have marks. Undo the score imports first." };
    return { error: "The import could not be undone. Nothing was changed." };
  }

  revalidatePath("/dashboard", "layout");
  return { ok: true };
}
