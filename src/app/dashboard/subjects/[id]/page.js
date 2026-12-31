import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentYear } from "@/lib/year";
import {
  loadResults,
  weighted,
  groupBy,
  bandOf,
  bandSlices,
  loadAssessments,
  mergeAssessments,
  mean,
  loadTermNames,
  termName,
  assessmentLabel,
  BANDS,
  BAND_LABEL,
  fmt,
} from "@/lib/analytics";
import ScoreBar from "@/components/ScoreBar";
import { BarChart, PieChart } from "@/components/charts";
import { predict, outlookOf, MIN_RESULTS } from "@/lib/prediction";

export const dynamic = "force-dynamic";

const TERMS = [1, 2, 3];
const SORTS = { high: "Highest first", low: "Lowest first", name: "Name" };

export default async function SubjectPage({ params, searchParams }) {
  const { id } = await params;
  const sp = await searchParams;
  const subjectId = Number(id);
  if (!Number.isInteger(subjectId)) notFound();

  const subject = await db.subject.findUnique({ where: { id: subjectId } });
  if (!subject) notFound();
  const year = await getCurrentYear();
  if (!year) notFound();
  const termNames = await loadTermNames(year.id);

  const classId = Number(sp?.class) || null;
  const sort = SORTS[sp?.sort] ? sp.sort : "high";

  const rows = await loadResults(year.id, undefined, subjectId);
  const assessments = mergeAssessments(
    await loadAssessments(year.id, { subjectId }),
  );
  const topics = [
    ...groupBy(
      assessments.filter((a) => a.topic),
      (a) => a.topic,
    ),
  ]
    .map(([topic, items]) => ({
      topic,
      avg: mean(items.flatMap((a) => a.results.map((r) => r.p))),
      count: items.length,
    }))
    .filter((t) => t.avg != null)
    .sort((a, b) => a.avg - b.avg);
  const students = rows.length
    ? await db.student.findMany({
        where: { id: { in: [...new Set(rows.map((r) => r.studentId))] } },
        include: {
          classGroup: { select: { id: true, name: true, gradeLevel: true } },
        },
      })
    : [];
  const studentById = new Map(students.map((s) => [s.id, s]));

  const passMark = Number(subject.passMark ?? 50);
  const outlooks = students
    .map((st) => {
      const ps = assessments
        .map((a) => a.results.find((r) => r.studentId === st.id)?.p)
        .filter((v) => v != null);
      return { student: st, ...predict(ps, passMark) };
    })
    .filter((o) => o.enough);
  const expectedPassRate = mean(outlooks.map((o) => o.chance * 100));
  const outlookSlices = [
    { cls: "strong", label: "Likely to pass" },
    { cls: "ontrack", label: "Uncertain" },
    { cls: "support", label: "Needs attention" },
  ].map((o) => ({
    ...o,
    value: outlooks.filter((x) => outlookOf(x.chance).cls === o.cls).length,
  }));
  const needHelp = outlooks
    .filter((o) => o.chance < 0.75)
    .sort((a, b) => a.chance - b.chance)
    .slice(0, 10);

  // One entry per student.
  let perStudent = [...groupBy(rows, (x) => x.studentId)]
    .map(([sid, items]) => {
      const termAvg = {};
      for (const [t, ti] of groupBy(items, (x) => x.term))
        termAvg[t] = weighted(ti);
      const nums = Object.keys(termAvg)
        .map(Number)
        .sort((a, b) => a - b);
      return {
        student: studentById.get(sid),
        avg: weighted(items),
        termAvg,
        change:
          nums.length >= 2
            ? termAvg[nums[nums.length - 1]] - termAvg[nums[nums.length - 2]]
            : null,
      };
    })
    .filter((s) => s.student && s.avg != null);

  const overall = weighted(rows);
  const bands = { strong: 0, ontrack: 0, support: 0 };
  perStudent.forEach((s) => bands[bandOf(s.avg)]++);
  const buckets = Array.from({ length: 10 }, (_, i) => ({
    label: i === 9 ? "90–100" : `${i * 10}–${i * 10 + 9}`,
    count: 0,
    cls:
      i * 10 >= BANDS.strong
        ? "strong"
        : i * 10 >= BANDS.onTrack
          ? "ontrack"
          : "support",
  }));
  perStudent.forEach(
    (s) => buckets[Math.min(9, Math.floor(s.avg / 10))].count++,
  );
  const histMax = Math.max(
    4,
    Math.ceil(Math.max(...buckets.map((b) => b.count)) / 4) * 4,
  );

  const best = perStudent.reduce(
    (m, s) => (m == null || s.avg > m ? s.avg : m),
    null,
  );
  const worst = perStudent.reduce(
    (m, s) => (m == null || s.avg < m ? s.avg : m),
    null,
  );

  const byTerm = [...groupBy(rows, (x) => x.term)]
    .map(([n, items]) => ({ n, avg: weighted(items) }))
    .filter((t) => t.avg != null)
    .sort((a, b) => a.n - b.n);

  const classRows = rows.map((r) => ({
    ...r,
    classId: studentById.get(r.studentId)?.classGroup.id,
  }));
  const byClass = [
    ...groupBy(
      classRows.filter((r) => r.classId),
      (x) => x.classId,
    ),
  ]
    .map(([cid, items]) => ({
      name: studentById.get(items[0].studentId).classGroup.name,
      avg: weighted(items),
      count: new Set(items.map((i) => i.studentId)).size,
    }))
    .filter((c) => c.avg != null)
    .sort((a, b) => a.name.localeCompare(b.name));

  const classOptions = [
    ...new Map(students.map((s) => [s.classGroup.id, s.classGroup.name])),
  ].sort((a, b) => a[1].localeCompare(b[1]));

  if (classId)
    perStudent = perStudent.filter((s) => s.student.classGroupId === classId);
  perStudent.sort((a, b) =>
    sort === "name"
      ? a.student.fullName.localeCompare(b.student.fullName)
      : sort === "low"
        ? a.avg - b.avg
        : b.avg - a.avg,
  );

  const link = (over) => {
    const q = new URLSearchParams();
    const next = { class: classId || "", sort, ...over };
    Object.entries(next).forEach(([k, v]) => v && q.set(k, v));
    const s = q.toString();
    return `/dashboard/subjects/${subjectId}${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <p>
        <Link href="/dashboard/subjects">← All subjects</Link>
      </p>
      <h1>{subject.name}</h1>
      <p className="muted">Academic year {year.name}</p>

      {rows.length === 0 ? (
        <section className="empty">
          <h2>No results yet</h2>
          <p>Scores for this subject will appear here after you import them.</p>
        </section>
      ) : (
        <>
          <dl className="stats">
            <div>
              <dt>Overall average</dt>
              <dd>{fmt(overall)}</dd>
            </div>
            <div>
              <dt>Students</dt>
              <dd>{students.length}</dd>
            </div>
            <div>
              <dt>Highest</dt>
              <dd>{fmt(best)}</dd>
            </div>
            <div>
              <dt>Lowest</dt>
              <dd>{fmt(worst)}</dd>
            </div>
          </dl>

          <div className="grid-2">
            <section className="card">
              <h2>Student performance</h2>
              <PieChart
                label="Student performance"
                slices={bandSlices(bands)}
              />
              {byTerm.length > 0 && (
                <>
                  <h2 className="sub">Average by term</h2>
                  <ul className="bars">
                    {byTerm.map((t) => (
                      <li key={t.n}>
                        <span>{termName(termNames, t.n)}</span>
                        <ScoreBar
                          value={t.avg}
                          label={termName(termNames, t.n)}
                        />
                        <strong>{fmt(t.avg)}</strong>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>

            <section className="card">
              <h2>Average by class</h2>
              <ul className="bars">
                {byClass.map((c) => (
                  <li key={c.name}>
                    <span>
                      {c.name} <small className="muted">({c.count})</small>
                    </span>
                    <ScoreBar value={c.avg} label={`Class ${c.name}`} />
                    <strong>{fmt(c.avg)}</strong>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <section className="card">
            <h2>Score distribution</h2>
            <p className="muted small">
              Number of students in each score range (percent).
            </p>
            <BarChart
              label="Number of students by score range"
              categories={buckets.map((b) => b.label)}
              series={[
                {
                  name: "Students",
                  classes: buckets.map((b) => b.cls),
                  values: buckets.map((b) => b.count),
                },
              ]}
              max={histMax}
              height={180}
            />
          </section>

          <section className="card">
            <h2>Quizzes and assessments</h2>
            <div className="table-wrap flat">
              <table>
                <thead>
                  <tr>
                    <th>Term</th>
                    <th>Name</th>
                    <th>Topic</th>
                    <th>Out of</th>
                    <th>Students</th>
                    <th>Average</th>
                    <th>Highest</th>
                    <th>Lowest</th>
                  </tr>
                </thead>
                <tbody>
                  {assessments.map((a) => (
                    <tr key={a.key}>
                      <td>{termName(termNames, a.term)}</td>
                      <td>{assessmentLabel(a, termNames)}</td>
                      <td>{a.topic || <span className="muted">—</span>}</td>
                      <td>{a.maxVaries ? "varies" : a.max}</td>
                      <td>{a.students}</td>
                      <td>
                        <div className="score-cell">
                          <ScoreBar value={a.avg} label={a.title} />
                          <strong>{fmt(a.avg)}</strong>
                        </div>
                      </td>
                      <td>{fmt(a.high)}</td>
                      <td>{fmt(a.low)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {topics.length > 0 && (
            <section className="card">
              <h2>Average by topic</h2>
              <p className="muted small">
                Lowest first on the left, so the weakest topics are easy to
                spot.
              </p>
              <BarChart
                label="Average score by topic"
                categories={topics.map((t) => t.topic)}
                series={[
                  {
                    name: "Average",
                    classes: topics.map((t) => bandOf(t.avg)),
                    values: topics.map((t) => t.avg),
                  },
                ]}
                height={180}
              />
            </section>
          )}

          <section className="card">
            <h2>Outlook for passing</h2>
            <p className="muted small">
              Pass mark {passMark}%. A rough estimate from each student&apos;s
              results so far, not a forecast. A student needs at least{" "}
              {MIN_RESULTS} results to be included.
            </p>
            {outlooks.length === 0 ? (
              <p className="muted">
                Not enough results yet. Import more quizzes or assessments for
                this subject.
              </p>
            ) : (
              <>
                <p>
                  {outlooks.length} of {students.length} students have enough
                  results. Expected pass rate:{" "}
                  <strong>{fmt(expectedPassRate)}</strong>
                </p>
                <PieChart
                  label="Students by outlook for passing"
                  slices={outlookSlices}
                />
                {needHelp.length === 0 ? (
                  <p className="muted">
                    Every student with enough results has a 75% or better chance
                    of passing.
                  </p>
                ) : (
                  <div className="table-wrap flat">
                    <table>
                      <thead>
                        <tr>
                          <th>Student</th>
                          <th>Class</th>
                          <th>Results</th>
                          <th>Expected next</th>
                          <th>Chance to pass</th>
                          <th>Outlook</th>
                        </tr>
                      </thead>
                      <tbody>
                        {needHelp.map((o) => {
                          const ol = outlookOf(o.chance);
                          return (
                            <tr key={o.student.id}>
                              <td>
                                <Link
                                  href={`/dashboard/students/${o.student.id}`}
                                >
                                  {o.student.fullName}
                                </Link>
                              </td>
                              <td>{o.student.classGroup.name}</td>
                              <td>
                                {o.n}
                                {o.limited && (
                                  <small className="muted"> limited data</small>
                                )}
                              </td>
                              <td>{fmt(o.expected)}</td>
                              <td>{fmt(o.chance * 100)}</td>
                              <td>
                                <span className={`chip ${ol.cls}`}>
                                  {ol.label}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </section>

          <section className="card">
            <h2>Every student</h2>
            <p className="muted small">
              Sort:{" "}
              {Object.entries(SORTS).map(([k, text], i) => (
                <span key={k}>
                  {i > 0 && " · "}
                  {k === sort ? (
                    <strong>{text}</strong>
                  ) : (
                    <Link href={link({ sort: k })}>{text}</Link>
                  )}
                </span>
              ))}
              {classOptions.length > 1 && (
                <>
                  {" "}
                  · Class:{" "}
                  {!classId ? (
                    <strong>All</strong>
                  ) : (
                    <Link href={link({ class: "" })}>All</Link>
                  )}
                  {classOptions.map(([cid, name]) => (
                    <span key={cid}>
                      {" · "}
                      {cid === classId ? (
                        <strong>{name}</strong>
                      ) : (
                        <Link href={link({ class: cid })}>{name}</Link>
                      )}
                    </span>
                  ))}
                </>
              )}
            </p>
            <div className="table-wrap flat">
              <table>
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Class</th>
                    <th>Score</th>
                    {TERMS.map((t) => (
                      <th key={t}>{termName(termNames, t)}</th>
                    ))}
                    <th>Change</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {perStudent.map((s) => {
                    const band = bandOf(s.avg);
                    return (
                      <tr key={s.student.id}>
                        <td>
                          <Link href={`/dashboard/students/${s.student.id}`}>
                            {s.student.fullName}
                          </Link>
                        </td>
                        <td>{s.student.classGroup.name}</td>
                        <td>
                          <div className="score-cell">
                            <ScoreBar
                              value={s.avg}
                              marker={overall}
                              label={s.student.fullName}
                            />
                            <strong>{fmt(s.avg)}</strong>
                          </div>
                        </td>
                        {TERMS.map((t) => (
                          <td key={t}>{fmt(s.termAvg[t])}</td>
                        ))}
                        <td>
                          {s.change == null
                            ? "—"
                            : s.change > 0
                              ? `▲ +${Math.round(s.change)}`
                              : s.change < 0
                                ? `▼ ${Math.round(s.change)}`
                                : "0"}
                        </td>
                        <td>
                          <span className={`chip ${band}`}>
                            {BAND_LABEL[band]}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="muted small">
              The tick on each bar marks the overall average for this subject.
            </p>
          </section>
        </>
      )}
    </>
  );
}
