import { unzipSync, strFromU8 } from "fflate";

// Reads the first sheet of an .xlsx into a grid of numbers and text, plus merged cell ranges.
const MAX_UNZIPPED = 50 * 1024 * 1024;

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
const attr = (tag, name) => {
  const m = tag.match(new RegExp(`\\b${name}="([^"]*)"`));
  return m ? decode(m[1]) : "";
};
function textRuns(xml) {
  const clean = xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "");
  let out = "";
  for (const m of clean.matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)) out += m[1] ? decode(m[1]) : "";
  return out;
}
const colIndex = (letters) => letters.split("").reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;

export function readGrid(buffer) {
  let files;
  try {
    files = unzipSync(new Uint8Array(buffer), {
      filter: (f) =>
        f.originalSize < MAX_UNZIPPED &&
        /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(f.name),
    });
  } catch {
    throw new Error("Not a valid .xlsx file.");
  }
  const read = (name) => (files[name] ? strFromU8(files[name]) : "");

  const sheets = [...read("xl/workbook.xml").matchAll(/<sheet\b[^>]*>/g)].map((m) => ({
    name: attr(m[0], "name"),
    rid: attr(m[0], "r:id"),
  }));
  if (sheets.length === 0) throw new Error("The workbook has no sheets.");

  let target = "";
  for (const m of read("xl/_rels/workbook.xml.rels").matchAll(/<Relationship\b[^>]*>/g))
    if (attr(m[0], "Id") === sheets[0].rid) target = attr(m[0], "Target");
  target = target.replace(/^\//, "");
  const xml = read(target.startsWith("xl/") ? target : `xl/${target}`);
  if (!xml) throw new Error("Could not read the first sheet.");

  const shared = [...read("xl/sharedStrings.xml").matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map((m) =>
    m[1] ? textRuns(m[1]) : ""
  );

  const value = (attrs, inner) => {
    const type = attr(attrs, "t");
    const v = (inner.match(/<v\b[^>]*>([\s\S]*?)<\/v>/) || [])[1];
    if (type === "inlineStr") return textRuns(inner).trim();
    if (v == null) return "";
    if (type === "s") return (shared[Number(v)] ?? "").trim();
    if (type === "str") return decode(v).trim();
    if (type === "b") return v === "1" ? "TRUE" : "FALSE";
    if (type === "e") return "";
    const n = Number(v);
    return Number.isFinite(n) ? n : decode(v).trim();
  };

  const rows = [];
  let maxCol = 0;
  let auto = 0;
  for (const rm of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    auto += 1;
    const r = (Number(attr(rm[1], "r")) || auto) - 1;
    if (r > 5000) throw new Error("The sheet has too many rows.");
    const row = rows[r] || (rows[r] = []);
    for (const cm of (rm[2] || "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = attr(cm[1], "r").match(/^([A-Z]+)/);
      if (!ref) continue;
      const c = colIndex(ref[1]);
      if (c > 100) continue;
      const v = value(cm[1], cm[2] || "");
      if (v !== "") {
        row[c] = v;
        maxCol = Math.max(maxCol, c);
      }
    }
  }

  const merges = [...xml.matchAll(/<mergeCell\b[^>]*>/g)]
    .map((m) => attr(m[0], "ref").match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/))
    .filter(Boolean)
    .map((m) => ({ r1: m[2] - 1, c1: colIndex(m[1]), r2: m[4] - 1, c2: colIndex(m[3]) }));

  return { sheet: sheets[0].name, otherSheets: sheets.length - 1, rows, maxCol, merges };
}
