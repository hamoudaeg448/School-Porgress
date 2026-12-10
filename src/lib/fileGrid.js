import { readGrid } from "./xlsxGrid";
import { docxGrid } from "./docxTables";
import { detectKind } from "./fileKind";

// One grid (rows, columns, merged cells) from either an Excel sheet or a Word table.
export function readAnyGrid(buffer) {
  const kind = detectKind(buffer);
  if (kind === "excel") return readGrid(buffer);
  if (kind === "word") return docxGrid(buffer);
  throw new Error("Not a valid .xlsx or .docx file.");
}
