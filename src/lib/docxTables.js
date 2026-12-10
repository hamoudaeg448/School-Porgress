import { unzipSync, strFromU8 } from "fflate";

// Reads the tables and loose paragraphs of a Word document. Column spans (merged header cells) are kept.

function decode(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, e) => {
    const k = e.toLowerCase();
    if (k === "amp") return "&";
    if (k === "lt") return "<";
    if (k === "gt") return ">";
    if (k === "quot") return '"';
    if (k === "apos") return "'";
    const code = k[1] === "x" ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
    try { return String.fromCodePoint(code); } catch { return ""; }
  });
}

const TOKEN = /<w:(tbl|tr|tc|p)\b[^>]*?(\/)?>|<\/w:(tbl|tr|tc|p)>|<w:gridSpan\b[^>]*?w:val="(\d+)"|<w:vMerge\b([^>]*)>|<w:t\b[^>]*>([^<]*)<\/w:t>/g;

function layout(cellRows) {
  const rows = [];
  const merges = [];
  let maxCol = -1;
  cellRows.forEach((cells, r) => {
    const row = [];
    let c = 0;
    for (const cell of cells) {
      if (cell.v !== "continue" && cell.text) row[c] = cell.text;
      if (cell.span > 1) merges.push({ r1: r, c1: c, r2: r, c2: c + cell.span - 1 });
      c += cell.span;
    }
    maxCol = Math.max(maxCol, c - 1);
    rows[r] = row;
  });
  return { rows, merges, maxCol };
}

export function readDocxTables(buffer) {
  let files;
  try {
    files = unzipSync(new Uint8Array(buffer), { filter: (f) => f.name === "word/document.xml" && f.originalSize < 80 * 1024 * 1024 });
  } catch {
    throw new Error("Not a valid .docx file.");
  }
  if (!files["word/document.xml"]) throw new Error("Not a valid .docx file.");
  const xml = strFromU8(files["word/document.xml"]).replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g, "");

  const tables = [];
  const paragraphs = [];
  const stack = [];
  const nearest = (k) => {
    for (let i = stack.length - 1; i >= 0; i--) if (stack[i].k === k) return stack[i];
    return null;
  };

  for (const m of xml.matchAll(TOKEN)) {
    if (m[6] !== undefined) {
      const p = nearest("p");
      if (p) p.text += decode(m[6]);
    } else if (m[4]) {
      const tc = nearest("tc");
      if (tc) tc.span = Number(m[4]);
    } else if (m[5] !== undefined) {
      const tc = nearest("tc");
      if (tc) tc.v = /w:val="restart"/.test(m[5]) ? "restart" : "continue";
    } else if (m[1]) {
      if (!m[2]) stack.push({ k: m[1], text: "", parts: [], cells: [], rows: [], span: 1, v: null });
    } else {
      const node = stack.pop();
      if (!node) continue;
      const parent = stack[stack.length - 1];
      if (node.k === "p") {
        const t = node.text.replace(/\s+/g, " ").trim();
        if (!t) continue;
        if (parent && parent.k === "tc") parent.parts.push(t);
        else paragraphs.push(t);
      } else if (node.k === "tc") {
        if (parent && parent.k === "tr") parent.cells.push({ text: node.parts.join(" ").trim(), span: node.span, v: node.v });
      } else if (node.k === "tr") {
        if (parent && parent.k === "tbl") parent.rows.push(node.cells);
      } else if (node.k === "tbl") {
        tables.push(layout(node.rows));
      }
    }
  }
  return { tables, paragraphs };
}

// The largest table of the document as a grid, in the same shape the Excel reader returns.
export function docxGrid(buffer) {
  const { tables } = readDocxTables(buffer);
  const usable = tables.filter((t) => t.rows.length >= 2 && t.maxCol >= 1);
  if (usable.length === 0) throw new Error("No table was found in the Word document.");
  const best = usable.reduce((a, b) => (b.rows.length * (b.maxCol + 1) > a.rows.length * (a.maxCol + 1) ? b : a));
  const rows = best.rows.map((r) => r.map((v) => (typeof v === "string" && /^\d+(\.\d+)?$/.test(v) ? Number(v) : v)));
  return { sheet: "Word table", otherSheets: usable.length - 1, rows, maxCol: best.maxCol, merges: best.merges };
}

const ID_RE = /^(no\.?|id|number|#|code|(student|std|pupil|seat)\s*(no\.?|id|number|code))$/i;
const NAME_RE = /name/i;

// A class list in Word: a table (number and name columns) or one student per line ("1. Ahmed Ali").
export function readStudentListDocx(buffer) {
  const { tables, paragraphs } = readDocxTables(buffer);
  const usable = tables.filter((t) => t.rows.length >= 1 && t.maxCol >= 1);
  const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
  const rows = [];

  if (usable.length) {
    const t = usable.reduce((a, b) => (b.rows.length > a.rows.length ? b : a));
    const head = (t.rows[0] || []).map(clean);
    const hasHeader = head.some((x) => ID_RE.test(x) || NAME_RE.test(x));
    let idIdx = head.findIndex((x) => ID_RE.test(x));
    let nameIdx = head.findIndex((x) => NAME_RE.test(x) && !ID_RE.test(x));
    if (idIdx < 0) idIdx = 0;
    if (nameIdx < 0) nameIdx = idIdx === 0 ? 1 : 0;
    t.rows.forEach((r, i) => {
      if (hasHeader && i === 0) return;
      const no = clean(r[idIdx]);
      const name = clean(r[nameIdx]);
      if (no || name) rows.push({ line: i + 1, no, name });
    });
    return { sheet: "Word table", otherSheets: usable.length - 1, rows };
  }

  paragraphs.forEach((p, i) => {
    const m = p.match(/^(\d{1,6})[\s.)\-:–]+(\D.*)$/);
    if (m && /[A-Za-z\u0600-\u06ff]/.test(m[2])) rows.push({ line: i + 1, no: m[1], name: clean(m[2]) });
  });
  return { sheet: "Word document", otherSheets: 0, rows };
}
