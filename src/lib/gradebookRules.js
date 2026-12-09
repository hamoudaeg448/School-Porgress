// Pure functions: no database, safe to run in the browser and on the server.

const ABSENT_RE = /^(a|ab|abs|absent|-|—|n\/a|na)$/i;
export const TYPES = ["QUIZ", "ASSIGNMENT", "EXAM", "OTHER"];

export function readValue(raw, zeroIsAbsent) {
  if (raw == null || raw === "") return { kind: "blank" };
  if (typeof raw === "number") return raw === 0 && zeroIsAbsent ? { kind: "absent" } : { kind: "value", value: raw };
  const t = String(raw).trim();
  if (!t) return { kind: "blank" };
  if (ABSENT_RE.test(t)) return { kind: "absent" };
  const n = Number(t.replace(",", "."));
  return Number.isFinite(n) ? readValue(n, zeroIsAbsent) : { kind: "invalid", text: t };
}

// The mark that counts for one student on one assessment: the retake score replaces the original.
// kind: ok | over (outside 0..max) | nomax | absent | blank | invalid
export function effectiveMark(values, col, zeroIsAbsent) {
  let pick = readValue(values[col.index], zeroIsAbsent);
  let retake = false;
  if (col.retakeIndex != null) {
    const r = readValue(values[col.retakeIndex], zeroIsAbsent);
    if (r.kind === "value") {
      pick = r;
      retake = true;
    }
  }
  if (pick.kind !== "value") return pick;
  if (!(col.max > 0)) return { kind: "nomax", value: pick.value, retake };
  if (pick.value < 0 || pick.value > col.max) return { kind: "over", value: pick.value, retake };
  return { kind: "ok", value: pick.value, retake };
}

// Anything coming back from the browser is cleaned before use.
const str = (v, n) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const numOrNull = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function sanitizeRows(input) {
  if (!Array.isArray(input)) return [];
  return input.slice(0, 2000).map((r) => {
    const values = {};
    for (const [k, v] of Object.entries(r?.values || {}).slice(0, 120)) {
      if (!/^\d{1,3}$/.test(k)) continue;
      if (typeof v === "number" && Number.isFinite(v)) values[k] = v;
      else if (typeof v === "string") values[k] = v.slice(0, 20);
    }
    return { line: numOrNull(r?.line) ?? 0, name: str(r?.name, 191), code: str(r?.code, 50), values };
  });
}

export function sanitizeColumns(input) {
  if (!Array.isArray(input)) return [];
  return input.slice(0, 40).map((c) => ({
    index: numOrNull(c?.index) ?? -1,
    title: str(c?.title, 60),
    max: numOrNull(c?.max),
    topic: str(c?.topic, 191),
    type: TYPES.includes(c?.type) ? c.type : "OTHER",
    weight: Math.min(10, Math.max(0, numOrNull(c?.weight) ?? 1)),
    date: /^\d{4}-\d{2}-\d{2}$/.test(c?.date || "") ? c.date : "",
    retakeIndex: numOrNull(c?.retakeIndex),
    include: Boolean(c?.include),
  }));
}
