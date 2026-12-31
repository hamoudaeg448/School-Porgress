import Outlook from "@/components/Outlook";
import ScoreBar from "@/components/ScoreBar";
import { BarChart } from "@/components/charts";
import { BAND_LABEL, bandOf, fmt, groupBy, mean, isReportResult, termName } from "@/lib/analytics";

const TERMS = [1, 2, 3];

export default function ReportCard({ report, cls, year, classOverall, school, printed, termNames }) {
  const { student, subjects, quizzes, outlook, overall, band, strengths, weaknesses } = report;

  // Quizzes and assessments are shown as charts (the term summary is already in the table above).
  const inTerm = quizzes.filter((q) => !isReportResult(q));
  const bySubject = [...groupBy(inTerm, (q) => q.subjectId)];
  const topics = [...groupBy(inTerm.filter((q) => q.topic), (q) => q.topic)].map(([topic, items]) => ({
    topic,
    mine: mean(items.map((q) => q.my.p)),
    cls: mean(items.flatMap((q) => q.results.map((r) => r.p))),
  }));

  return (
    <article className="report">
      <header className="report-head">
        {school && <p className="school">{school}</p>}
        <h1>Student progress report</h1>
        <p className="muted">Academic year {year.name}</p>
      </header>

      <dl className="report-meta">
        <div><dt>Student</dt><dd>{student.fullName}</dd></div>
        <div><dt>Number</dt><dd>{student.studentCode}</dd></div>
        <div><dt>Grade</dt><dd>{cls.gradeLevel}</dd></div>
        <div><dt>Class</dt><dd>{cls.name}</dd></div>
        <div><dt>Printed</dt><dd>{printed}</dd></div>
      </dl>

      {subjects.length === 0 ? (
        <p className="muted">No results have been recorded for this student yet.</p>
      ) : (
        <>
          <dl className="report-meta">
            <div><dt>Overall average</dt><dd>{fmt(overall)}</dd></div>
            <div><dt>Class average</dt><dd>{fmt(classOverall)}</dd></div>
            <div><dt>Status</dt><dd>{BAND_LABEL[band]}</dd></div>
          </dl>

          <h2>Results by subject</h2>
          <table>
            <thead>
              <tr>
                <th>Subject</th><th>Score</th><th>Class avg</th>
                {TERMS.map((t) => <th key={t}>{termName(termNames, t)}</th>)}
                <th>Change</th><th>Status</th>
              </tr>
            </thead>
            <tbody>
              {subjects.map((s) => (
                <tr key={s.name}>
                  <td>{s.name}</td>
                  <td>
                    <div className="score-cell">
                      <ScoreBar value={s.avg} marker={s.classAvg} label={s.name} />
                      <strong>{fmt(s.avg)}</strong>
                    </div>
                  </td>
                  <td>{fmt(s.classAvg)}</td>
                  {TERMS.map((t) => <td key={t}>{fmt(s.termAvg[t])}</td>)}
                  <td>{s.change == null ? "—" : s.change > 0 ? `+${Math.round(s.change)}` : Math.round(s.change)}</td>
                  <td>{BAND_LABEL[bandOf(s.avg)]}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="report-cols">
            <section>
              <h2>Strengths</h2>
              {strengths.length === 0 ? <p className="muted">None flagged yet.</p> : (
                <ul>{strengths.map((s) => <li key={s.name}><strong>{s.name}</strong> ({fmt(s.avg)}): {s.strengths.join(", ")}</li>)}</ul>
              )}
            </section>
            <section>
              <h2>Areas to improve</h2>
              {weaknesses.length === 0 ? <p className="muted">None flagged.</p> : (
                <ul>{weaknesses.map((s) => <li key={s.name}><strong>{s.name}</strong> ({fmt(s.avg)}): {s.weaknesses.join(", ")}</li>)}</ul>
              )}
            </section>
          </div>

          {bySubject.length > 0 && (
            <>
              <h2>Quizzes and assessments</h2>
              <p className="muted small">Each bar is one quiz or assessment, as a percentage. The grey bar is the class average.</p>
              <div className="report-charts">
                {bySubject.map(([sid, items]) => (
                  <figure key={sid} className="report-chart">
                    <h3>{items[0].subject}</h3>
                    <BarChart
                      label={`${items[0].subject}: quizzes and assessments`}
                      categories={items.map((q) => q.title)}
                      series={[
                        { name: "This student", cls: "accent", values: items.map((q) => q.my.p) },
                        { name: "Class average", cls: "muted", values: items.map((q) => q.classAvg) },
                      ]}
                      height={120}
                    />
                  </figure>
                ))}
              </div>
            </>
          )}

          {topics.length > 0 && (
            <figure className="report-chart">
              <h2>By topic</h2>
              <BarChart
                label="Student and class average by topic"
                categories={topics.map((t) => t.topic)}
                series={[
                  { name: "This student", cls: "accent", values: topics.map((t) => t.mine) },
                  { name: "Class average", cls: "muted", values: topics.map((t) => t.cls) },
                ]}
                height={110}
              />
            </figure>
          )}

          <Outlook rows={outlook} />
        </>
      )}

      <div className="report-sign">
        <div><span>Teacher&apos;s comments</span><i className="line" /><i className="line" /></div>
        <div><span>Signature and date</span><i className="line" /></div>
      </div>
    </article>
  );
}
