import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import {
  loadResults,
  weighted,
  groupBy,
  bandOf,
  judge,
  loadAssessments,
  isReportResult,
  assessmentLabel,
  mean,
  loadTermNames,
  termName,
  BANDS,
  BAND_LABEL,
  fmt,
} from "@/lib/analytics";
import ScoreBar from "@/components/ScoreBar";
import { EditStudentForm, DeleteStudentForm } from "../forms";
import {
  BarChart,
  PieChart,
  CandleChart,
  RangeChart,
} from "@/components/charts";
import { predict, outlookOf, MIN_RESULTS } from "@/lib/prediction";

export const dynamic = "force-dynamic";

const TERMS = [1, 2, 3];

export default async function StudentProfile({ params }) {
  const { id } = await params;
  const sid = Number(id);
  if (!Number.isInteger(sid)) notFound();

  const student = await db.student.findUnique({
    where: { id: sid },
    include: { classGroup: true },
  });
  if (!student) notFound();

  const markCount = await db.result.count({ where: { studentId: student.id } });
  const yearClasses = await db.classGroup.findMany({
    where: { yearId: student.classGroup.yearId },
    orderBy: [{ gradeLevel: "asc" }, { name: "asc" }],
    select: { id: true, name: true },
  });
  const classmates = await db.student.findMany({
    where: { classGroupId: student.classGroupId },
    select: { id: true },
  });
  const all = await loadResults(
    student.classGroup.yearId,
    classmates.map((c) => c.id),
  );
  const mine = all.filter((x) => x.studentId === student.id);

  const subjects = [...groupBy(mine, (x) => x.subjectId)]
    .map(([subjectId, items]) => {
      const termAvg = {};
      for (const [t, ti] of groupBy(items, (x) => x.term))
        termAvg[t] = weighted(ti);
      const nums = Object.keys(termAvg)
        .map(Number)
        .sort((a, b) => a - b);
      const change =
        nums.length >= 2
          ? termAvg[nums[nums.length - 1]] - termAvg[nums[nums.length - 2]]
          : null;
      const s = {
        name: items[0].subject,
        avg: weighted(items),
        classAvg: weighted(all.filter((x) => x.subjectId === subjectId)),
        termAvg,
        change,
      };
      return { ...s, ...judge(s) };
    })
    .filter((s) => s.avg != null)
    .sort((a, b) => a.name.localeCompare(b.name));

  const overall = weighted(mine);
  const classOverall = weighted(all);
  const band = bandOf(overall);
  const strengths = subjects
    .filter((s) => s.strengths.length)
    .sort((a, b) => b.avg - a.avg);
  const weaknesses = subjects
    .filter((s) => s.weaknesses.length)
    .sort((a, b) => a.avg - b.avg);

  const termNames = await loadTermNames(student.classGroup.yearId);
  const classAssessments = await loadAssessments(student.classGroup.yearId, {
    classGroupId: student.classGroupId,
  });
  const quizRows = classAssessments
    .map((a) => {
      const my = a.results.find((r) => r.studentId === student.id);
      return my
        ? { ...a, my, classAvg: mean(a.results.map((r) => r.p)) }
        : null;
    })
    .filter(Boolean)
    .sort((x, y) => x.subject.localeCompare(y.subject) || x.date - y.date);
  const topicBars = [
    ...groupBy(
      quizRows.filter((q) => q.topic),
      (q) => q.topic,
    ),
  ].map(([topic, items]) => ({
    topic,
    mine: mean(items.map((q) => q.my.p)),
    cls: mean(items.flatMap((q) => q.results.map((r) => r.p))),
  }));

  const subjectInfo = new Map(
    classAssessments.map((a) => [
      a.subjectId,
      { name: a.subject, passMark: a.passMark },
    ]),
  );
  const bySubject = [...groupBy(quizRows, (q) => q.subjectId)];
  const outlookRows = bySubject
    .map(([sid, items]) => ({
      ...subjectInfo.get(sid),
      of: classAssessments.filter((a) => a.subjectId === sid).length,
      ...predict(
        items.map((q) => q.my.p),
        subjectInfo.get(sid).passMark,
      ),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const outlookEnough = outlookRows.filter((o) => o.enough);
  // In-term work only (the report card's term summary is left out). quizRows are in date order,
  // so the first and last result of each term are the open and close.
  const candleSets = [
    ...groupBy(
      quizRows.filter((q) => !isReportResult(q)),
      (q) => q.subjectId,
    ),
  ]
    .map(([sid, items]) => ({
      name: subjectInfo.get(sid).name,
      candles: [...groupBy(items, (q) => q.term)]
        .sort((a, b) => a[0] - b[0])
        .map(([t, its]) => {
          const ps = its.map((q) => q.my.p);
          return {
            label: termName(termNames, t),
            open: ps[0],
            close: ps[ps.length - 1],
            high: Math.max(...ps),
            low: Math.min(...ps),
            count: ps.length,
          };
        }),
    }))
    .filter((s) => s.candles.some((c) => c.count >= 2));

  // Gap to the "strong" target, by subject: where the most points can be gained.
  const gapSlices = subjects
    .filter((s) => s.avg < BANDS.strong)
    .map((s) => ({ label: s.name, value: BANDS.strong - s.avg }))
    .sort((a, b) => b.value - a.value)
    .map((s, i) => ({ ...s, cls: `p${(i % 6) + 1}` }));

  return (
    <>
      <p>
        <Link href="/dashboard/students">← All students</Link>
      </p>
      <h1>{student.fullName}</h1>
      <p className="muted">
        ID {student.studentCode} · Grade {student.classGroup.gradeLevel} · Class{" "}
        {student.classGroup.name}
      </p>
      <p>
        <Link href={`/dashboard/students/${student.id}/report`}>
          Print progress report
        </Link>
      </p>

      {subjects.length === 0 ? (
        <section className="empty">
          <h2>No results yet</h2>
          <p>
            Scores will appear here once results are imported for this student.
          </p>
        </section>
      ) : (
        <>
          <dl className="stats">
            <div>
              <dt>Overall average</dt>
              <dd>{fmt(overall)}</dd>
            </div>
            <div>
              <dt>Class average</dt>
              <dd>{fmt(classOverall)}</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>
                <span className={`chip big ${band}`}>{BAND_LABEL[band]}</span>
              </dd>
            </div>
            <div>
              <dt>Results recorded</dt>
              <dd>{mine.length}</dd>
            </div>
          </dl>

          <div className="grid-2">
            <section className="card">
              <h2>Strengths</h2>
              {strengths.length === 0 ? (
                <p className="muted">No clear strengths flagged yet.</p>
              ) : (
                <ul className="reasons">
                  {strengths.map((s) => (
                    <li key={s.name}>
                      <strong>{s.name}</strong>{" "}
                      <span className="muted">{fmt(s.avg)}</span>
                      <br />
                      <small>{s.strengths.join(" · ")}</small>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="card">
              <h2>Areas to improve</h2>
              {weaknesses.length === 0 ? (
                <p className="muted">No concerns flagged.</p>
              ) : (
                <ul className="reasons">
                  {weaknesses.map((s) => (
                    <li key={s.name}>
                      <strong>{s.name}</strong>{" "}
                      <span className="muted">{fmt(s.avg)}</span>
                      <br />
                      <small>{s.weaknesses.join(" · ")}</small>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <div className="grid-2">
            <section className="card">
              <h2>Compared with the class</h2>
              <BarChart
                label="Student score and class average by subject"
                categories={subjects.map((s) => s.name)}
                series={[
                  {
                    name: "This student",
                    cls: "accent",
                    values: subjects.map((s) => s.avg),
                  },
                  {
                    name: "Class average",
                    cls: "muted",
                    values: subjects.map((s) => s.classAvg),
                  },
                ]}
              />
            </section>
            <section className="card">
              <h2>Where to focus</h2>
              <p className="muted small">
                Share of the gap to the {BANDS.strong}% target, by subject.
              </p>
              {gapSlices.length > 0 ? (
                <PieChart
                  label="Share of the gap to the target by subject"
                  slices={gapSlices}
                  unit=" pts"
                />
              ) : (
                <p className="muted">
                  Every subject is at or above the {BANDS.strong}% target.
                </p>
              )}
            </section>
          </div>

          <section className="card">
            <h2>Scores by subject</h2>
            <p className="muted small">
              The tick on each bar marks the class average.
            </p>
            <div className="table-wrap flat">
              <table>
                <thead>
                  <tr>
                    <th>Subject</th>
                    <th>Score</th>
                    <th>Class avg</th>
                    {TERMS.map((t) => (
                      <th key={t}>{termName(termNames, t)}</th>
                    ))}
                    <th>Change</th>
                  </tr>
                </thead>
                <tbody>
                  {subjects.map((s) => (
                    <tr key={s.name}>
                      <td>{s.name}</td>
                      <td>
                        <div className="score-cell">
                          <ScoreBar
                            value={s.avg}
                            marker={s.classAvg}
                            label={s.name}
                          />
                          <strong>{fmt(s.avg)}</strong>
                        </div>
                      </td>
                      <td>{fmt(s.classAvg)}</td>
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
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {outlookRows.length > 0 && (
            <section className="card">
              <h2>Outlook by subject</h2>
              <p className="muted small">
                A rough estimate from this student&apos;s results so far, not a
                forecast. At least {MIN_RESULTS} results are needed in a
                subject.
              </p>
              {outlookEnough.length > 0 && (
                <>
                  <div className="grid-2 flat-grid">
                    <div>
                      <h3>Chance to pass</h3>
                      <BarChart
                        label="Chance of passing the next assessment by subject"
                        categories={outlookEnough.map((o) => o.name)}
                        series={[
                          {
                            name: "Chance to pass",
                            classes: outlookEnough.map(
                              (o) => outlookOf(o.chance).cls,
                            ),
                            values: outlookEnough.map((o) => o.chance * 100),
                          },
                        ]}
                        height={160}
                      />
                    </div>
                    <div>
                      <h3>Expected result and likely range</h3>
                      <RangeChart
                        label="Expected next result, likely range and pass mark by subject"
                        items={outlookEnough.map((o) => ({
                          label: o.name,
                          low: o.low,
                          high: o.high,
                          expected: o.expected,
                          pass: o.passMark,
                          cls: outlookOf(o.chance).cls,
                        }))}
                      />
                    </div>
                  </div>
                  <h3>Pass or not, by subject</h3>
                  <div className="pie-grid">
                    {outlookEnough.map((o) => {
                      const pass = Math.round(o.chance * 100);
                      return (
                        <div key={o.name} className="pie-card">
                          <h4>{o.name}</h4>
                          <PieChart
                            label={`Chance of passing ${o.name}`}
                            unit="%"
                            hidePercent
                            slices={[
                              {
                                label: "Chance to pass",
                                value: pass,
                                cls: "strong",
                              },
                              {
                                label: "Chance not to pass",
                                value: 100 - pass,
                                cls: "support",
                              },
                            ]}
                          />
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
              <div className="table-wrap flat">
                <table>
                  <thead>
                    <tr>
                      <th>Subject</th>
                      <th>Pass mark</th>
                      <th>Results</th>
                      <th>Expected next</th>
                      <th>Likely range</th>
                      <th>Chance to pass</th>
                      <th>Chance not to pass</th>
                      <th>Outlook</th>
                    </tr>
                  </thead>
                  <tbody>
                    {outlookRows.map((o) => {
                      const ol = o.enough ? outlookOf(o.chance) : null;
                      return (
                        <tr key={o.name}>
                          <td>{o.name}</td>
                          <td>{o.passMark}%</td>
                          <td>
                            {o.n}
                            {o.limited && (
                              <small className="muted"> limited data</small>
                            )}
                          </td>
                          {o.enough ? (
                            <>
                              <td>{fmt(o.expected)}</td>
                              <td>
                                {fmt(o.low)} to {fmt(o.high)}
                              </td>
                              <td>{fmt(o.chance * 100)}</td>
                              <td>{fmt((1 - o.chance) * 100)}</td>
                              <td>
                                <span className={`chip ${ol.cls}`}>
                                  {ol.label}
                                </span>
                              </td>
                            </>
                          ) : (
                            <td colSpan={5} className="muted">
                              Not enough results yet: marks in {o.n} of {o.of}{" "}
                              assessments for this subject
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {candleSets.map((c) => (
            <section className="card" key={c.name}>
              <h2>{c.name}: score range by term</h2>
              <CandleChart
                label={`${c.name} score range by term`}
                candles={c.candles}
              />
            </section>
          ))}

          {quizRows.length > 0 && (
            <section className="card">
              <h2>Quizzes and assessments</h2>
              <div className="table-wrap flat">
                <table>
                  <thead>
                    <tr>
                      <th>Subject</th>
                      <th>Name</th>
                      <th>Topic</th>
                      <th>Term</th>
                      <th>Score</th>
                      <th>Percent</th>
                      <th>Class average</th>
                    </tr>
                  </thead>
                  <tbody>
                    {quizRows.map((q) => (
                      <tr key={q.id}>
                        <td>{q.subject}</td>
                        <td>{assessmentLabel(q, termNames)}</td>
                        <td>{q.topic || <span className="muted">—</span>}</td>
                        <td>{termName(termNames, q.term)}</td>
                        <td>
                          {q.my.score}/{q.max}
                        </td>
                        <td>{fmt(q.my.p)}</td>
                        <td>{fmt(q.classAvg)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {topicBars.length > 0 && (
            <section className="card">
              <h2>By topic</h2>
              <p className="muted small">
                Where this student is below the class on a topic is an area to
                improve.
              </p>
              <BarChart
                label="Student and class average by topic"
                categories={topicBars.map((t) => t.topic)}
                series={[
                  {
                    name: "This student",
                    cls: "accent",
                    values: topicBars.map((t) => t.mine),
                  },
                  {
                    name: "Class average",
                    cls: "muted",
                    values: topicBars.map((t) => t.cls),
                  },
                ]}
                height={180}
              />
            </section>
          )}
        </>
      )}

      <section className="card">
        <h2>Manage student</h2>
        <EditStudentForm
          student={{
            id: student.id,
            studentCode: student.studentCode,
            fullName: student.fullName,
            classGroupId: student.classGroupId,
          }}
          classes={yearClasses}
          hasMarks={markCount > 0}
        />
        <DeleteStudentForm
          student={{ id: student.id, fullName: student.fullName }}
          marks={markCount}
        />
      </section>
    </>
  );
}
