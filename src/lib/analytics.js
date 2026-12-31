import { db } from "./db";

// Performance bands (percent). Easy to change in one place.
export const BANDS = { strong: 80, onTrack: 60 };
export const BAND_LABEL = {
  strong: "Strong",
  ontrack: "On track",
  support: "Needs support",
};

export function bandOf(p) {
  if (p == null) return null;
  if (p >= BANDS.strong) return "strong";
  if (p >= BANDS.onTrack) return "ontrack";
  return "support";
}

export const bandSlices = (b) => [
  {
    label: `${BAND_LABEL.strong} (${BANDS.strong}% and above)`,
    value: b.strong,
    cls: "strong",
  },
  {
    label: `${BAND_LABEL.ontrack} (${BANDS.onTrack}–${BANDS.strong - 1}%)`,
    value: b.ontrack,
    cls: "ontrack",
  },
  {
    label: `${BAND_LABEL.support} (below ${BANDS.onTrack}%)`,
    value: b.support,
    cls: "support",
  },
];

export const fmt = (n) => (n == null ? "—" : `${Math.round(n)}%`);
const r = (n) => Math.round(n);

// One flat row per result, with the score converted to a percentage.
export async function loadResults(yearId, studentIds, subjectId) {
  const rows = await db.result.findMany({
    where: {
      assessment: { term: { yearId }, ...(subjectId ? { subjectId } : {}) },
      ...(studentIds ? { studentId: { in: studentIds } } : {}),
    },
    select: {
      studentId: true,
      score: true,
      assessment: {
        select: {
          subjectId: true,
          maxScore: true,
          weight: true,
          subject: { select: { name: true } },
          term: { select: { number: true } },
        },
      },
    },
  });
  return rows.map((x) => ({
    studentId: x.studentId,
    subjectId: x.assessment.subjectId,
    subject: x.assessment.subject.name,
    term: x.assessment.term.number,
    p: (Number(x.score) / Number(x.assessment.maxScore)) * 100,
    w: Number(x.assessment.weight),
  }));
}

// Weighted average percentage (exams can count more than quizzes).
export function weighted(items) {
  const total = items.reduce((s, i) => s + i.w, 0);
  return total > 0 ? items.reduce((s, i) => s + i.p * i.w, 0) / total : null;
}

export function groupBy(items, keyFn) {
  const map = new Map();
  for (const it of items) {
    const k = keyFn(it);
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(it);
  }
  return map;
}

// Plain, explainable rules for strengths and weaknesses of one subject.
// s = { avg, classAvg, change }
export function judge(s) {
  const strengths = [];
  const weaknesses = [];
  const gap = s.classAvg != null ? s.avg - s.classAvg : null;
  if (s.avg >= BANDS.strong) strengths.push(`Average of ${r(s.avg)}%`);
  if (gap != null && gap >= 10)
    strengths.push(`${r(gap)} points above the class average`);
  if (s.avg < BANDS.onTrack)
    weaknesses.push(`Average of ${r(s.avg)}%, below ${BANDS.onTrack}%`);
  if (gap != null && gap <= -10)
    weaknesses.push(`${r(-gap)} points below the class average`);
  if (s.change != null && s.change <= -10)
    weaknesses.push(`Dropped ${r(-s.change)} points since the previous term`);
  return { strengths, weaknesses };
}

export const mean = (a) =>
  a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;

// The "Term 1 Result" assessments created by the report-card import.
export const isReportResult = (a) => /^Term \d+ Result$/.test(a.title);

// Every assessment of the year with its results as percentages.
export async function loadAssessments(
  yearId,
  { classGroupId, subjectId } = {},
) {
  const rows = await db.assessment.findMany({
    where: {
      term: { yearId },
      ...(classGroupId ? { classGroupId } : {}),
      ...(subjectId ? { subjectId } : {}),
    },
    select: {
      id: true,
      title: true,
      topic: true,
      type: true,
      date: true,
      maxScore: true,
      subjectId: true,
      classGroupId: true,
      subject: { select: { name: true, passMark: true } },
      term: { select: { number: true } },
      results: { select: { studentId: true, score: true } },
    },
    orderBy: [{ date: "asc" }, { id: "asc" }],
  });
  return rows.map((a) => {
    const max = Number(a.maxScore);
    return {
      id: a.id,
      title: a.title,
      topic: a.topic || "",
      type: a.type,
      date: a.date,
      max,
      subjectId: a.subjectId,
      subject: a.subject.name,
      passMark: Number(a.subject.passMark),
      classGroupId: a.classGroupId,
      term: a.term.number,
      results: a.results.map((r) => ({
        studentId: r.studentId,
        score: Number(r.score),
        p: (Number(r.score) / max) * 100,
      })),
    };
  });
}

// The same quiz given to several classes becomes one entry.
export function mergeAssessments(list) {
  return [
    ...groupBy(
      list,
      (a) => `${a.subjectId}:${a.term}:${a.title.toLowerCase()}`,
    ).values(),
  ]
    .map((g) => {
      const results = g.flatMap((a) => a.results);
      const ps = results.map((r) => r.p);
      return {
        key: `${g[0].subjectId}:${g[0].term}:${g[0].title}`,
        id: Math.min(...g.map((a) => a.id)),
        title: g[0].title,
        topic: g.find((a) => a.topic)?.topic || "",
        type: g[0].type,
        subjectId: g[0].subjectId,
        subject: g[0].subject,
        term: g[0].term,
        date: g.map((a) => a.date).sort((x, y) => x - y)[0],
        max: g[0].max,
        maxVaries: g.some((a) => a.max !== g[0].max),
        students: new Set(results.map((r) => r.studentId)).size,
        avg: mean(ps),
        high: ps.length ? Math.max(...ps) : null,
        low: ps.length ? Math.min(...ps) : null,
        results,
      };
    })
    .sort((a, b) => a.date - b.date || a.id - b.id);
}

// Term names are editable, so pages show the name from the database rather than "Term 1".
export async function loadTermNames(yearId) {
  const terms = await db.term.findMany({
    where: { yearId },
    orderBy: { number: "asc" },
    select: { number: true, name: true },
  });
  return Object.fromEntries(terms.map((t) => [t.number, t.name]));
}
export const termName = (names, n) => names?.[n] || `Term ${n}`;

// The report-card import titles its results "Term 1 Result" after the term NUMBER; show the term's current name instead.
export const assessmentLabel = (a, names) =>
  isReportResult(a) ? `${termName(names, a.term)} result` : a.title;
