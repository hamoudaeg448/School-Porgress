import { normalizeNo } from "./studentSheet";

// rows: [{ id, name, current, input }]. Returns the changes to make and any problems found.
export function planRenumber(rows) {
  const errors = [];
  const used = new Map();
  const finals = rows.map((r) => {
    const code = normalizeNo(String(r.input ?? "").trim());
    if (!code) errors.push(`${r.name}: the number is empty.`);
    else if (code.length > 50) errors.push(`${r.name}: the number is too long.`);
    else if (used.has(code)) errors.push(`Number ${code} is used twice (${used.get(code)} and ${r.name}).`);
    else used.set(code, r.name);
    return { ...r, code };
  });
  return { errors, updates: finals.filter((r) => r.code && r.code !== r.current).map((r) => ({ id: r.id, code: r.code })) };
}
