import { parseGradebookGrid } from "./gradebook";
import { readValue } from "./gradebookRules";
import { readReportCards } from "./reportCards";
import { readAnyGrid } from "./fileGrid";
import { docxGrid } from "./docxTables";
import { detectKind } from "./fileKind";

// Students down the side, one column per subject (header like "Math/100"): the same cards a Word report card gives.
export function cardsFromGrid(grid) {
  const p = parseGradebookGrid(grid);
  const cols = p.columns.filter((c) => c.include);
  if (cols.length === 0) throw new Error("No subject columns with marks were found.");
  return p.rows.map((r) => ({
    name: r.name, code: r.code || "", stage: null, term: null, heading: "", source: "excel",
    rows: cols.map((c) => {
      const v = readValue(r.values[c.index], false);
      return { subject: c.title, full: c.max ?? 100, mark: v.kind === "value" ? v.value : null };
    }),
  }));
}

// Word report cards, or a results table in Excel or Word.
export function readReportFile(buffer) {
  const kind = detectKind(buffer);
  if (kind === "excel") return cardsFromGrid(readAnyGrid(buffer));
  if (kind === "word") {
    const cards = readReportCards(buffer);
    if (cards.length > 0) return cards;
    return cardsFromGrid(docxGrid(buffer));
  }
  throw new Error("Not a valid .xlsx or .docx file.");
}
