import { BarChart, PieChart, RangeChart } from "@/components/charts";
import { fmt } from "@/lib/analytics";
import { outlookOf, MIN_RESULTS } from "@/lib/prediction";

// "Outlook by subject": used on the student profile and on the printed report.
export default function Outlook({ rows }) {
  const outlookEnough = rows.filter((o) => o.enough);
  if (rows.length === 0) return null;
  return (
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
                    {rows.map((o) => {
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
  );
}
