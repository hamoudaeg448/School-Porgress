// A deliberately simple, explainable estimate. It is NOT machine learning and not a forecast:
// it projects the next result from the student's own recent results and how much they vary.
export const MIN_RESULTS = 2;

const sum = (a) => a.reduce((s, x) => s + x, 0);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Standard normal cumulative distribution (Abramowitz and Stegun approximation).
export function normCdf(z) {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const poly =
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) *
      t +
      0.254829592) *
    t;
  const erf = 1 - poly * Math.exp(-x * x);
  return 0.5 * (1 + (z < 0 ? -erf : erf));
}

// ps: percentages, oldest first. passMark: percent needed to pass.
export function predict(ps, passMark) {
  const n = ps.length;
  if (n < MIN_RESULTS) return { enough: false, n };

  // Recent level: the last three results, newest counting most.
  const last = ps.slice(-3);
  const w = [1, 2, 3].slice(3 - last.length);
  const level = sum(last.map((p, i) => p * w[i])) / sum(w);

  // Trend: points gained or lost per assessment, applied at half strength and capped.
  const xm = (n - 1) / 2;
  const ym = sum(ps) / n;
  const slope =
    sum(ps.map((p, i) => (i - xm) * (p - ym))) /
    sum(ps.map((_, i) => (i - xm) ** 2));
  const expected = clamp(level + clamp(0.5 * slope, -15, 15), 0, 100);

  // Spread: how much this student's results move, never assumed to be tiny.
  const sd = Math.sqrt(sum(ps.map((p) => (p - ym) ** 2)) / (n - 1));
  // The fewer the results, the less a small spread can be trusted, so the floor is higher.
  const floor = n >= 5 ? 8 : n >= 3 ? 10 : 12;
  const spread = Math.max(sd, floor) * Math.sqrt(1 + 1 / n);

  const chance = 1 - normCdf((passMark - expected) / spread);
  return {
    enough: true,
    n,
    limited: n < 4,
    expected,
    spread,
    slope,
    chance,
    low: clamp(expected - spread, 0, 100),
    high: clamp(expected + spread, 0, 100),
  };
}

export function outlookOf(chance) {
  if (chance >= 0.75) return { label: "Likely to pass", cls: "strong" };
  if (chance >= 0.4) return { label: "Uncertain", cls: "ontrack" };
  return { label: "Needs attention", cls: "support" };
}
