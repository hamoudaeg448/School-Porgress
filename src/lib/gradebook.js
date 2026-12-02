import { readGrid } from "./xlsxGrid";

// Reads a teacher's gradebook: student names in column A, assessments across the top,
// headers like "quiz 1/50" (maximum after the slash), merged topic cells and "retake" columns.

const TITLE_RE = /\b(quiz|test|exam|assessment|mock|homework|assignment|midterm|final|project)\b/i;
const RETAKE_RE = /re-?take|resit|make-?up/i;
const SUMMARY_RE = /^(average|avg|mean|total|max|min|maximum|minimum|highest|lowest)\b/i;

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
  const g = readGrid(buffer);
  const cell = (r, c) => (g.rows[r] ? g.rows[r][c] : undefined);
  const warnings = [];

  // First student row: text in column A and either scores beside it or no header-like text.
  let first = -1;
  for (let r = 0; r < g.rows.length && first < 0; r++) {
    const a = cell(r, 0);
    if (typeof a !== "string" || !a) continue;
    let nums = false, others = false;
    for (let c = 1; c <= g.maxCol; c++) {
      const v = cell(r, c);
      if (v === undefined) continue;
      others = true;
      if (numeric(v)) nums = true;
    }
    if (nums || (!others && !/name|student/i.test(a))) first = r;
  }
  if (first < 0) throw new Error("No student rows with scores were found.");

  // Header text per column, with merged cells spread across the columns they cover.
  const hdr = [];
  for (let r = 0; r < first; r++) {
    hdr[r] = [];
    for (let c = 0; c <= g.maxCol; c++) {
      const v = cell(r, c);
      hdr[r][c] = v === undefined ? "" : clean(v);
    }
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
  for (let c = 1; c <= g.maxCol; c++) {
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
    const a = cell(r, 0);
    if (typeof a !== "string" || !a.trim()) continue;
    if (SUMMARY_RE.test(a.trim())) {
      warnings.push(`Row ${r + 1} (“${clean(a)}”) looks like a summary row and was ignored.`);
      continue;
    }
    const values = {};
    for (let c = 1; c <= g.maxCol; c++) if (cell(r, c) !== undefined) values[c] = cell(r, c);
    rows.push({ line: r + 1, name: clean(a), values });
  }

  return { sheet: g.sheet, otherSheets: g.otherSheets, columns, retakeScores, rows, warnings };
}
