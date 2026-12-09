import ScoreBar from "@/components/ScoreBar";
import { BAND_LABEL, bandOf, fmt } from "@/lib/analytics";

const TERMS = [1, 2, 3];

export default function ReportCard({ report, cls, year, classOverall, school, printed }) {
  const { student, subjects, quizzes, overall, band, strengths, weaknesses } = report;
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
                {TERMS.map((t) => <th key={t}>T{t}</th>)}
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

          {quizzes.length > 0 && (
            <>
              <h2>Quizzes and assessments</h2>
              <table>
                <thead>
                  <tr><th>Subject</th><th>Name</th><th>Topic</th><th>Term</th><th>Score</th><th>Percent</th><th>Class avg</th></tr>
                </thead>
                <tbody>
                  {quizzes.map((q) => (
                    <tr key={q.id}>
                      <td>{q.subject}</td><td>{q.title}</td><td>{q.topic || "—"}</td><td>T{q.term}</td>
                      <td>{q.my.score}/{q.max}</td><td>{fmt(q.my.p)}</td><td>{fmt(q.classAvg)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </>
      )}

      <div className="report-sign">
        <div><span>Teacher&apos;s comments</span><i className="line" /><i className="line" /></div>
        <div><span>Signature and date</span><i className="line" /></div>
      </div>
    </article>
  );
}
