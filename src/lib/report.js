import { db } from "./db";
import { loadResults, loadAssessments, loadTermNames, weighted, groupBy, bandOf, judge, mean } from "./analytics";

// Everything a printed report needs, for one student or for a whole class.
export async function loadReports({ classGroupId, studentId }) {
  const cls = await db.classGroup.findUnique({ where: { id: classGroupId }, include: { year: true } });
  if (!cls) return null;

  const classmates = await db.student.findMany({ where: { classGroupId }, orderBy: [{ studentCode: "asc" }] });
  const rows = await loadResults(cls.yearId, classmates.map((s) => s.id));
  const assessments = await loadAssessments(cls.yearId, { classGroupId });
  const classOverall = weighted(rows);
  const termNames = await loadTermNames(cls.yearId);

  const reports = classmates
    .filter((s) => !studentId || s.id === studentId)
    .map((student) => {
      const mine = rows.filter((x) => x.studentId === student.id);
      const subjects = [...groupBy(mine, (x) => x.subjectId)]
        .map(([subjectId, items]) => {
          const termAvg = {};
          for (const [t, ti] of groupBy(items, (x) => x.term)) termAvg[t] = weighted(ti);
          const nums = Object.keys(termAvg).map(Number).sort((a, b) => a - b);
          const s = {
            name: items[0].subject,
            avg: weighted(items),
            classAvg: weighted(rows.filter((x) => x.subjectId === subjectId)),
            termAvg,
            change: nums.length >= 2 ? termAvg[nums[nums.length - 1]] - termAvg[nums[nums.length - 2]] : null,
          };
          return { ...s, ...judge(s) };
        })
        .filter((s) => s.avg != null)
        .sort((a, b) => a.name.localeCompare(b.name));

      const quizzes = assessments
        .map((a) => {
          const my = a.results.find((r) => r.studentId === student.id);
          return my ? { ...a, my, classAvg: mean(a.results.map((r) => r.p)) } : null;
        })
        .filter(Boolean)
        .sort((x, y) => x.subject.localeCompare(y.subject) || x.date - y.date);

      const overall = weighted(mine);
      return {
        student, subjects, quizzes, overall, band: bandOf(overall),
        strengths: subjects.filter((s) => s.strengths.length).sort((a, b) => b.avg - a.avg),
        weaknesses: subjects.filter((s) => s.weaknesses.length).sort((a, b) => a.avg - b.avg),
      };
    });

  return { cls, year: cls.year, classOverall, termNames, reports };
}
