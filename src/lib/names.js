// Name matching shared by every import that identifies students by name.

export function normName(s) {
  return String(s || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, " ")
    .trim();
}
// Same words in any order, any case, any spacing -> same key.
export const nameKey = (s) => normName(s).split(" ").filter(Boolean).sort().join(" ");

function lev(a, b) {
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++)
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
const tokenSim = (a, b) => 1 - lev(a, b) / Math.max(a.length, b.length);

// 0..1. A short name can match a longer full name ("Ayham amir" ~ "Ayham Ameer Farouq Abdulaal"):
// every word of the shorter name is compared with its closest word in the longer one.
export function similarity(a, b) {
  let ta = normName(a).split(" ").filter(Boolean);
  let tb = normName(b).split(" ").filter(Boolean);
  if (!ta.length || !tb.length) return 0;
  if (ta.length > tb.length) [ta, tb] = [tb, ta];
  const avg = ta.reduce((s, x) => s + Math.max(...tb.map((y) => tokenSim(x, y))), 0) / ta.length;
  return avg * (0.6 + (0.4 * ta.length) / tb.length);
}

export const LIKELY_MIN = 0.6;

// items: [{ name }], candidates: [{ id, fullName }]. Each candidate is used at most once.
// Returns, per item: { status: "exact" | "likely" | "none", id, suggestions: [ids] }.
export function matchAll(items, candidates) {
  const out = items.map(() => ({ status: "none", id: null, suggestions: [] }));
  const taken = new Set();
  const done = new Set();

  const byKey = new Map();
  for (const c of candidates) {
    const k = nameKey(c.fullName);
    if (!byKey.has(k)) byKey.set(k, []);
    byKey.get(k).push(c);
  }
  items.forEach((it, i) => {
    const hits = (byKey.get(nameKey(it.name)) || []).filter((c) => !taken.has(c.id));
    if (hits.length) {
      out[i] = { status: hits.length === 1 ? "exact" : "likely", id: hits[0].id, suggestions: [] };
      taken.add(hits[0].id);
      done.add(i);
    }
  });

  const scores = new Map();
  items.forEach((it, i) => {
    if (!done.has(i)) scores.set(i, candidates.map((c) => similarity(it.name, c.fullName)));
  });

  const pairs = [];
  for (const [i, row] of scores) row.forEach((s, j) => s >= LIKELY_MIN && !taken.has(candidates[j].id) && pairs.push([s, i, j]));
  pairs.sort((a, b) => b[0] - a[0]);
  for (const [, i, j] of pairs) {
    if (done.has(i) || taken.has(candidates[j].id)) continue;
    out[i] = { status: "likely", id: candidates[j].id, suggestions: [] };
    taken.add(candidates[j].id);
    done.add(i);
  }

  for (const [i, row] of scores) {
    out[i].suggestions = row
      .map((s, j) => ({ s, id: candidates[j].id }))
      .filter((x) => x.s >= 0.4 && x.id !== out[i].id)
      .sort((a, b) => b.s - a.s)
      .slice(0, 3)
      .map((x) => x.id);
  }
  return out;
}
