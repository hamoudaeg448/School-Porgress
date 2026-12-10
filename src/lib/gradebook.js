import { readAnyGrid } from "./fileGrid";
import { normalizeNo } from "./studentSheet";

// Reads a teacher's gradebook: students down the left (a student-number column, a name column, or both),
// assessments across the top, headers like "quiz 1/50" (maximum after the slash), merged topic cells
// and "retake" columns.

const TITLE_RE = /\b(quiz|test|exam|assessment|mock|homework|assignment|midterm|final|project)\b/i;
const RETAKE_RE = /re-?take|resit|make-?up/i;
const SUMMARY_RE = /^(average|avg|mean|total|max|min|maximum|minimum|highest|lowest)\b/i;
const ID_RE = /^(no\.?|id|number|#|code|(student|std|pupil|seat)\s*(no\.?|id|number|code))$/i;
const NAME_RE = /name/i;

const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const titleOf = (p) => cap(clean(String(p).replace(/\/\s*[\d.]*\s*$/, "").replace(/[()]/g, "")));
const maxOf = (p) => {
  const m = String(p).match(/\/\s*(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : null;
};
const topicOf = (p) => clean(String(p).replace(/[()]/g, "").replace(/^[\s\d.]+/, "").replace(/\s*&\s*/g, " & "));
const typeOf = (t) =>
  /quiz/i.test(t) ? "QUIZ" : /exam|mock|midterm|final|test/i.test(t) ? "EXAM" : /assess|assign|homework|project/i.test(t) ? "ASSIGNMENT" : "OTHER";
const letter = (i) => {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};
const numeric = (v) => typeof v === "number" || (typeof v === "string" && /^\d+(\.\d+)?$/.test(v));

export function parseGradebook(buffer) {
  return parseGradebookGrid(readAnyGrid(buffer));
}

export function parseGradebookGrid(g) {
  const cell = (r, c) => (g.rows[r] ? g.rows[r][c] : undefined);
  const warnings = [];
  const text = (r, c) => {
    const v = cell(r, c);
    return v === undefined ? "" : clean(v);
  };

  // Which columns hold the student number and the student name (looked for in the top rows).
  let idCol = null;
  let nameCol = null;
  for (let r = 0; r < Math.min(g.rows.length, 12); r++) {
    for (let c = 0; c <= Math.min(3, g.maxCol); c++) {
      const t = typeof cell(r, c) === "string" ? clean(cell(r, c)) : "";
      if (!t) continue;
      if (idCol === null && ID_RE.test(t)) idCol = c;
      else if (nameCol === null && !ID_RE.test(t) && NAME_RE.test(t)) nameCol = c;
    }
  }
  if (idCol === null && nameCol === null) nameCol = 0;
  const labelCols = [idCol, nameCol].filter((c) => c !== null);
  const isLabel = (c) => labelCols.includes(c);

  // A merged title across the page (school name, class, date) is never a student row.
  const titleRow = (r) => g.merges.some((m) => m.r1 === r && m.r2 === r && m.c2 - m.c1 >= 2);

  // First student row: a label (number or name) plus scores beside it, or a label with nothing else.
  let first = -1;
  for (let r = 0; r < g.rows.length && first < 0; r++) {
    if (titleRow(r)) continue;
    const labels = labelCols.map((c) => text(r, c)).filter(Boolean);
    if (!labels.length) continue;
    let nums = false, others = false;
    for (let c = 0; c <= g.maxCol; c++) {
      if (isLabel(c)) continue;
      const v = cell(r, c);
      if (v === undefined) continue;
      others = true;
      if (numeric(v)) nums = true;
    }
    const headerLike = labels.some((t) => ID_RE.test(t) || NAME_RE.test(t) || /student/i.test(t));
    if (nums || (!others && !headerLike)) first = r;
  }
  if (first < 0) throw new Error("No student rows with scores were found.");

  // Header text per column, with merged cells spread across the columns they cover.
  const hdr = [];
  for (let r = 0; r < first; r++) {
    hdr[r] = [];
    for (let c = 0; c <= g.maxCol; c++) hdr[r][c] = text(r, c);
  }
  for (const m of g.merges) {
    if (m.r1 >= first) continue;
    const t = hdr[m.r1]?.[m.c1] || "";
    if (!t) continue;
    for (let r = m.r1; r <= Math.min(m.r2, first - 1); r++)
      for (let c = m.c1; c <= Math.min(m.c2, g.maxCol); c++) if (!hdr[r][c]) hdr[r][c] = t;
  }

  const filledIn = (c) => {
    let n = 0;
    for (let r = first; r < g.rows.length; r++) if (cell(r, c) !== undefined) n++;
    return n;
  };

  const columns = [];
  let retakeScores = 0;
  let lastSig = "";
  let lastCol = -1;
  for (let c = 0; c <= g.maxCol; c++) {
    if (isLabel(c)) continue;
    const parts = [];
    for (let r = 0; r < first; r++) {
      const t = hdr[r][c];
      if (t && parts[parts.length - 1] !== t) parts.push(t);
    }
    if (!parts.length) continue;

    // A second column under the very same merged header (no heading of its own) is the retake.
    const sig = parts.join("|");
    const twin = lastCol === c - 1 && sig === lastSig;
    lastSig = sig;
    lastCol = c;

    if (twin || parts.some((p) => RETAKE_RE.test(p))) {
      const parent = [...columns].reverse().find((x) => x.index < c);
      if (parent && parent.retakeIndex == null) {
        parent.retakeIndex = c;
        retakeScores += filledIn(c);
      } else warnings.push(`Column ${letter(c)} looks like a retake but has no assessment before it.`);
      continue;
    }

    const titleParts = parts.filter((p) => TITLE_RE.test(p));
    const titlePart = titleParts.length ? titleParts[titleParts.length - 1] : parts[parts.length - 1];
    const title = titleOf(titlePart);
    const topic = titleParts.length ? parts.filter((p) => !TITLE_RE.test(p)).map(topicOf).find(Boolean) || "" : "";
    const max = parts.map(maxOf).find((m) => m != null) ?? null;
    const filled = filledIn(c);
    columns.push({
      index: c, letter: letter(c), title, max, topic, type: typeOf(title), weight: 1, date: "",
      retakeIndex: null, filled, include: filled > 0,
    });
  }

  const rows = [];
  for (let r = first; r < g.rows.length; r++) {
    const name = nameCol !== null && typeof cell(r, nameCol) === "string" ? clean(cell(r, nameCol)) : "";
    const rawCode = idCol !== null ? text(r, idCol) : "";
    const code = rawCode ? normalizeNo(rawCode) : "";
    if (!name && !code) continue;
    if (SUMMARY_RE.test(name || code)) {
      warnings.push(`Row ${r + 1} (“${name || code}”) looks like a summary row and was ignored.`);
      continue;
    }
    const values = {};
    for (let c = 0; c <= g.maxCol; c++) if (!isLabel(c) && cell(r, c) !== undefined) values[c] = cell(r, c);
    rows.push({ line: r + 1, name, code, values });
  }

  return {
    sheet: g.sheet, otherSheets: g.otherSheets, columns, retakeScores, rows, warnings,
    hasCode: idCol !== null, hasName: nameCol !== null,
  };
}
