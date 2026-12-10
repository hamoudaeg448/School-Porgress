import { readStudentSheet } from "./studentSheet";
import { readStudentListDocx } from "./docxTables";
import { detectKind } from "./fileKind";

// { sheet, otherSheets, rows: [{ line, no, name }] } from an Excel or a Word class list.
export async function readStudentList(buffer) {
  const kind = detectKind(buffer);
  if (kind === "excel") return readStudentSheet(buffer);
  if (kind === "word") return readStudentListDocx(buffer);
  throw new Error("Not a valid .xlsx or .docx file.");
}
