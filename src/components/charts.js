// Dependency-free SVG charts. Colours come from CSS classes (f-strong, f-p1, ...).
// Every chart also prints its numbers (labels or legend), so it never relies on colour alone.

const shorten = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const show = (n) => (Number.isInteger(n) ? n : n.toFixed(1));

// Grouped vertical bars. series: [{ name, cls, values: [] }] or { classes: [] } for per-bar colours.
export function BarChart({ categories, series, max = 100, height = 220, label }) {
  const left = 34, right = 8, top = 18, bottom = 30;
  const W = Math.max(360, categories.length * 72 + left + right);
  const H = top + height + bottom;
  const groupW = (W - left - right) / categories.length;
  const barW = Math.min(36, (groupW * 0.72) / series.length);
  const y = (v) => top + height - (Math.max(0, Math.min(max, v)) / max) * height;
  const ticks = [0, 1, 2, 3, 4].map((i) => (max * i) / 4);

  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} className="chart-svg" role="img" aria-label={label}>
        <title>{label}</title>
        {ticks.map((t) => (
          <g key={t}>
            <line className="grid" x1={left} x2={W - right} y1={y(t)} y2={y(t)} />
            <text x={left - 6} y={y(t) + 4} textAnchor="end">{show(t)}</text>
          </g>
        ))}
        {categories.map((cat, ci) => {
          const gx = left + ci * groupW + (groupW - barW * series.length) / 2;
          return (
            <g key={`${cat}-${ci}`}>
              {series.map((s, si) => {
                const v = s.values[ci];
                if (v == null) return null;
                const cls = s.classes ? s.classes[ci] : s.cls;
                const x = gx + si * barW;
                return (
                  <g key={si}>
                    <rect className={`f-${cls}`} x={x} y={y(v)} width={barW - 2} height={top + height - y(v)} rx="2">
                      <title>{`${s.name}: ${Math.round(v * 10) / 10}`}</title>
                    </rect>
                    <text className="val" x={x + (barW - 2) / 2} y={y(v) - 4} textAnchor="middle">{Math.round(v)}</text>
                  </g>
                );
              })}
              <text x={left + ci * groupW + groupW / 2} y={top + height + 17} textAnchor="middle">
                <title>{cat}</title>
                {shorten(cat, 12)}
              </text>
            </g>
          );
        })}
      </svg>
      {series.length > 1 && (
        <figcaption className="legend inline">
          {series.map((s) => (
            <span key={s.name}><i className={`swatch f-${s.cls}`} /> {s.name}</span>
          ))}
        </figcaption>
      )}
    </figure>
  );
}

// slices: [{ label, value, cls }]. unit is appended to the numbers in the legend.
export function PieChart({ slices, label, unit = "" }) {
  const data = slices.filter((s) => s.value > 0);
  const total = data.reduce((n, s) => n + s.value, 0);
  const C = 80, R = 72;
  const at = (a) => [C + R * Math.cos(a), C + R * Math.sin(a)];
  let angle = -Math.PI / 2;

  return (
    <figure className="chart pie">
      <svg viewBox="0 0 160 160" className="pie-svg" role="img" aria-label={label}>
        <title>{label}</title>
        {total === 0 ? (
          <circle cx={C} cy={C} r={R} className="f-empty" />
        ) : data.length === 1 ? (
          <circle cx={C} cy={C} r={R} className={`f-${data[0].cls}`} />
        ) : (
          data.map((s) => {
            const next = angle + (s.value / total) * 2 * Math.PI;
            const [x1, y1] = at(angle);
            const [x2, y2] = at(next);
            const d = `M ${C} ${C} L ${x1} ${y1} A ${R} ${R} 0 ${next - angle > Math.PI ? 1 : 0} 1 ${x2} ${y2} Z`;
            angle = next;
            return (
              <path key={s.label} d={d} className={`f-${s.cls}`}>
                <title>{`${s.label}: ${Math.round(s.value)}${unit}`}</title>
              </path>
            );
          })
        )}
      </svg>
      <ul className="legend">
        {slices.map((s) => (
          <li key={s.label}>
            <i className={`swatch f-${s.cls}`} /> {s.label}{" "}
            <strong>{Math.round(s.value)}{unit}</strong>{" "}
            <span className="muted">{total ? Math.round((s.value / total) * 100) : 0}%</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}
