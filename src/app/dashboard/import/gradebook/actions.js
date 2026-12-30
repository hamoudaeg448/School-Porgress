"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { parseGradebook } from "@/lib/gradebook";
import {
  effectiveMark,
  sanitizeRows,
  sanitizeColumns,
} from "@/lib/gradebookRules";
import { loadScope, matchRows } from "@/lib/gradebookImport";
import { FILE_EXT, BAD_EXT, UNREADABLE } from "@/lib/fileKind";

const MAX_BYTES = 5 * 1024 * 1024;
const OWN_ERRORS = [
  "Not a valid",
  "The workbook",
  "Could not",
  "The sheet",
  "No student",
  "No table",
];

async function requireAdmin() {
  const session = await getSession();
  if (!session || session.role !== "ADMIN") throw new Error("Not allowed");
  return session;
}

// Step 1: read the file and suggest student matches. Nothing is saved.
export async function previewGradebook(_prev, formData) {
  await requireAdmin();
  const scope = String(formData.get("scope") || "");
  const termId = Number(formData.get("termId"));
  const subjectId = Number(formData.get("subjectId"));
  const zeroIsAbsent = formData.get("zeroIsAbsent") === "on";
  const matchBy = String(formData.get("matchBy") || "auto");
  const file = formData.get("file");

  if (!scope) return { error: "Choose the class or grade the file is for." };
  if (!termId) return { error: "Choose the term." };
  if (!subjectId) return { error: "Choose the subject." };
  if (!file || typeof file === "string" || file.size === 0)
    return { error: "Choose an Excel or Word file." };
  if (!FILE_EXT.test(file.name)) return { error: BAD_EXT };
  if (file.size > MAX_BYTES) return { error: "The file is larger than 5 MB." };

  let parsed;
  try {
    parsed = parseGradebook(Buffer.from(await file.arrayBuffer()));
  } catch (e) {
    const known = OWN_ERRORS.some((k) => String(e?.message).startsWith(k));
    return { error: known ? e.message : UNREADABLE };
  }
  if (parsed.rows.length === 0) return { error: "No student rows were found." };
  if (matchBy === "code" && !parsed.hasCode)
    return {
      error:
        "This file has no student number column. Choose to match by name instead.",
    };
  if (matchBy === "name" && !parsed.hasName)
    return {
      error:
        "This file has no name column. Choose to match by student number instead.",
    };
  const byCode = matchBy === "code" || (matchBy === "auto" && parsed.hasCode);
  if (parsed.rows.length > 2000)
    return { error: "The file has more than 2000 students." };

  try {
    const [{ students, matches }, term, subject] = await Promise.all([
      matchRows(scope, parsed.rows, byCode),
      db.term.findUnique({ where: { id: termId } }),
      db.subject.findUnique({ where: { id: subjectId } }),
    ]);
    if (!term || !subject) return { error: "Choose a term and a subject." };
    return {
      at: Date.now(),
      fileName: file.name,
      scope,
      termId,
      subjectId,
      zeroIsAbsent,
      byCode,
      termName: term.name,
      subjectName: subject.name,
      students,
      matches,
      ...parsed,
    };
  } catch (e) {
    return { error: e.message };
  }
}

// Step 2: check everything again on the server, then save.
export async function importGradebook(_prev, formData) {
  const session = await requireAdmin();
  let p;
  try {
    p = JSON.parse(String(formData.get("payload") || "{}"));
  } catch {
    return { error: "Something went wrong. Upload the file again." };
  }
  const termId = Number(p.termId);
  const subjectId = Number(p.subjectId);
  const zeroIsAbsent = Boolean(p.zeroIsAbsent);
  const fileName = String(p.fileName || "").slice(0, 191);
  const rows = sanitizeRows(p.rows);
  const cols = sanitizeColumns(p.columns).filter((c) => c.include);
  const choices = p.choices && typeof p.choices === "object" ? p.choices : {};
  if (!rows.length || !cols.length)
    return { error: "Select at least one column to import." };

  let scoped;
  try {
    scoped = await loadScope(String(p.scope));
  } catch (e) {
    return { error: e.message };
  }
  const [term, subject] = await Promise.all([
    db.term.findFirst({ where: { id: termId, yearId: scoped.year.id } }),
    db.subject.findUnique({ where: { id: subjectId } }),
  ]);
  if (!term || !subject) return { error: "Choose a term and a subject." };

  const titles = new Set();
  for (const c of cols) {
    if (!c.title) return { error: "Every selected column needs a name." };
    if (!(c.max > 0)) return { error: `“${c.title}” needs a maximum mark.` };
    if (titles.has(c.title.toLowerCase()))
      return { error: `Two columns are named “${c.title}”.` };
    titles.add(c.title.toLowerCase());
  }

  const byId = new Map(scoped.students.map((s) => [s.id, s]));
  const chosen = new Map();
  for (let i = 0; i < rows.length; i++) {
    const sid = Number(choices[i]);
    if (!sid) continue;
    const s = byId.get(sid);
    if (!s) return { error: "A chosen student is not in the selected group." };
    if (chosen.has(sid))
      return {
        error: `Two rows are set to ${s.fullName}. Choose “Skip” for one of them.`,
      };
    chosen.set(sid, i);
  }

  const writes = [];
  const problems = [];
  for (const [sid, i] of chosen) {
    const s = byId.get(sid);
    const row = rows[i];
    for (const c of cols) {
      const m = effectiveMark(row.values, c, zeroIsAbsent);
      if (m.kind === "ok") writes.push({ s, c, value: m.value });
      else if (m.kind === "over")
        problems.push(
          `${row.name}: ${c.title}, ${m.value} is outside 0 to ${c.max}`,
        );
      else if (m.kind === "invalid")
        problems.push(`${row.name}: ${c.title}, “${m.text}” is not a number`);
    }
  }
  if (!writes.length) return { error: "There is nothing to save." };

  const key = (classId, title) => `${classId}:${title.toLowerCase()}`;
  const existing = await db.assessment.findMany({
    where: {
      subjectId,
      termId,
      classGroup: scoped.classWhere,
      title: { in: cols.map((c) => c.title) },
    },
  });
  const known = new Map(existing.map((a) => [key(a.classGroupId, a.title), a]));
  for (const w of writes) {
    const a = known.get(key(w.s.classGroupId, w.c.title));
    if (a && Number(a.maxScore) !== w.c.max)
      return {
        error: `“${w.c.title}” already exists with maximum ${Number(a.maxScore)}.`,
      };
  }

  const order = new Map(cols.map((c, k) => [c.index, k]));
  let created = 0;
  let updated = 0;
  try {
    await db.$transaction(
      async (tx) => {
        const batch = await tx.importBatch.create({
          data: {
            userId: Number(session.uid),
            fileName,
            status: "COMPLETED",
            rowCount: 0,
          },
        });
        const made = new Map();
        for (const w of writes) {
          const k = key(w.s.classGroupId, w.c.title);
          let a = made.get(k) || known.get(k);
          if (!made.has(k)) {
            // The file has no dates, so quizzes get consecutive days from the term start to keep their order.
            const date = w.c.date
              ? new Date(w.c.date)
              : w.c.type === "EXAM"
                ? term.endsOn
                : new Date(
                    term.startsOn.getTime() + order.get(w.c.index) * 86400000,
                  );
            if (a) {
              a = await tx.assessment.update({
                where: { id: a.id },
                data: {
                  topic: w.c.topic || null,
                  type: w.c.type,
                  weight: w.c.weight,
                  ...(w.c.date ? { date } : {}),
                },
              });
              updated++;
            } else {
              a = await tx.assessment.create({
                data: {
                  title: w.c.title,
                  topic: w.c.topic || null,
                  type: w.c.type,
                  subjectId,
                  classGroupId: w.s.classGroupId,
                  termId,
                  maxScore: w.c.max,
                  weight: w.c.weight,
                  date,
                },
              });
              created++;
            }
            made.set(k, a);
          }
          await tx.result.upsert({
            where: {
              assessmentId_studentId: { assessmentId: a.id, studentId: w.s.id },
            },
            update: { score: w.value, importBatchId: batch.id },
            create: {
              assessmentId: a.id,
              studentId: w.s.id,
              score: w.value,
              importBatchId: batch.id,
            },
          });
        }
        await tx.importBatch.update({
          where: { id: batch.id },
          data: { rowCount: writes.length },
        });
      },
      { timeout: 60000, maxWait: 10000 },
    );
  } catch {
    return {
      error:
        "The scores could not be saved and nothing was changed. Check that update-add-quiz-topic.sql has been run, then try again.",
    };
  }

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/students");
  revalidatePath("/dashboard/subjects");
  return {
    done: true,
    written: writes.length,
    students: new Set(writes.map((w) => w.s.id)).size,
    created,
    updated,
    skippedRows: rows.length - chosen.size,
    problems: problems.slice(0, 30),
    moreProblems: Math.max(0, problems.length - 30),
  };
}
