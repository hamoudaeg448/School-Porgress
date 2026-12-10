import { unzipSync } from "fflate";

export const FILE_EXT = /\.(xlsx|docx)$/i;
export const BAD_EXT = "Please upload an Excel (.xlsx) or Word (.docx) file. Older .xls or .doc files: open them and save in the newer format.";
export const UNREADABLE = "That file could not be read. Check that it is a valid Excel (.xlsx) or Word (.docx) file.";

// Tells Excel from Word by what is inside the file, not by its name.
export function detectKind(buffer) {
  const names = [];
  try {
    unzipSync(new Uint8Array(buffer), { filter: (f) => (names.push(f.name), false) });
  } catch {
    return null;
  }
  if (names.includes("xl/workbook.xml")) return "excel";
  if (names.includes("word/document.xml")) return "word";
  return null;
}
