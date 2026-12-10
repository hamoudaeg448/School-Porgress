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
  const maxChars = Math.max(10, Math.floor(groupW / 6.2)); // longer labels when there is room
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
                    <rect className={`bar f-${cls}`} style={{ "--i": ci * series.length + si }} x={x} y={y(v)} width={barW - 2} height={top + height - y(v)} rx="2">
                      <title>{`${s.name}: ${Math.round(v * 10) / 10}`}</title>
                    </rect>
                    <text className="val" style={{ "--i": ci * series.length + si }} x={x + (barW - 2) / 2} y={y(v) - 4} textAnchor="middle">{Math.round(v)}</text>
                  </g>
                );
              })}
              <text x={left + ci * groupW + groupW / 2} y={top + height + 17} textAnchor="middle">
                <title>{cat}</title>
                {shorten(cat, maxChars)}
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
export function PieChart({ slices, label, unit = "", hidePercent = false }) {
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
          <circle cx={C} cy={C} r={R} className={`slice f-${data[0].cls}`} />
        ) : (
          data.map((s, i) => {
            const next = angle + (s.value / total) * 2 * Math.PI;
            const [x1, y1] = at(angle);
            const [x2, y2] = at(next);
            const d = `M ${C} ${C} L ${x1} ${y1} A ${R} ${R} 0 ${next - angle > Math.PI ? 1 : 0} 1 ${x2} ${y2} Z`;
            angle = next;
            return (
              <path key={s.label} d={d} className={`slice f-${s.cls}`} style={{ "--i": i }}>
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
            {!hidePercent && <span className="muted">{total ? Math.round((s.value / total) * 100) : 0}%</span>}
          </li>
        ))}
      </ul>
    </figure>
  );
}

// One candle per period: body from the first to the last result, thin line from lowest to highest.
export function CandleChart({ candles, label, height = 200 }) {
  const left = 34, right = 8, top = 14, bottom = 30;
  const W = Math.max(360, candles.length * 90 + left + right);
  const H = top + height + bottom;
  const groupW = (W - left - right) / candles.length;
  const y = (v) => top + height - (Math.max(0, Math.min(100, v)) / 100) * height;
  const pct = (n) => `${Math.round(n)}%`;

  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} className="chart-svg" role="img" aria-label={label}>
        <title>{label}</title>
        {[0, 25, 50, 75, 100].map((t) => (
          <g key={t}>
            <line className="grid" x1={left} x2={W - right} y1={y(t)} y2={y(t)} />
            <text x={left - 6} y={y(t) + 4} textAnchor="end">{t}</text>
          </g>
        ))}
        {candles.map((c, i) => {
          const cx = left + i * groupW + groupW / 2;
          const bodyTop = y(Math.max(c.open, c.close));
          const bodyH = Math.max(2, y(Math.min(c.open, c.close)) - bodyTop);
          return (
            <g key={c.label}>
              <line className="wick" x1={cx} x2={cx} y1={y(c.high)} y2={y(c.low)} />
              <rect className={`candle-body ${c.close >= c.open ? "f-strong" : "f-support"}`} x={cx - 13} y={bodyTop} width="26" height={bodyH} rx="2">
                <title>{`${c.label}: started ${pct(c.open)}, ended ${pct(c.close)}, range ${pct(c.low)} to ${pct(c.high)}`}</title>
              </rect>
              <text x={cx} y={top + height + 17} textAnchor="middle">{c.label}</text>
            </g>
          );
        })}
      </svg>
      <ul className="legend">
        {candles.map((c) => (
          <li key={c.label}>
            <strong>{c.label}</strong>: started {pct(c.open)}, ended {pct(c.close)}
            {c.count > 1 && (c.close > c.open ? " (up)" : c.close < c.open ? " (down)" : " (level)")}, range {pct(c.low)} to {pct(c.high)}{" "}
            <span className="muted">({c.count} result{c.count === 1 ? "" : "s"})</span>
          </li>
        ))}
      </ul>
      <p className="muted small">The wide block runs from the first result of the term to the last. The thin line shows the highest and lowest result.</p>
    </figure>
  );
}

// Expected result and likely range for each item, with the pass mark as a line.
// items: [{ label, low, high, expected, pass, cls }]
export function RangeChart({ items, label }) {
  const left = 120, right = 18, top = 8, rowH = 36, bottom = 26, W = 560;
  const H = top + items.length * rowH + bottom;
  const x = (v) => left + (Math.max(0, Math.min(100, v)) / 100) * (W - left - right);
  const pct = (n) => `${Math.round(n)}%`;

  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} className="chart-svg" role="img" aria-label={label}>
        <title>{label}</title>
        {[0, 25, 50, 75, 100].map((t) => (
          <g key={t}>
            <line className="grid" x1={x(t)} x2={x(t)} y1={top} y2={top + items.length * rowH} />
            <text x={x(t)} y={H - 8} textAnchor="middle">{t}</text>
          </g>
        ))}
        {items.map((it, i) => {
          const cy = top + i * rowH + rowH / 2;
          return (
            <g key={it.label}>
              <text x={left - 10} y={cy + 4} textAnchor="end"><title>{it.label}</title>{shorten(it.label, 16)}</text>
              <rect className={`range-band f-${it.cls}`} style={{ "--i": i }} x={x(it.low)} y={cy - 6} width={Math.max(2, x(it.high) - x(it.low))} height="12" rx="6">
                <title>{`Likely range ${pct(it.low)} to ${pct(it.high)}`}</title>
              </rect>
              <line className="pass-line" x1={x(it.pass)} x2={x(it.pass)} y1={cy - 13} y2={cy + 13}>
                <title>{`Pass mark ${pct(it.pass)}`}</title>
              </line>
              <circle className={`range-dot f-${it.cls}`} style={{ "--i": i }} cx={x(it.expected)} cy={cy} r="6">
                <title>{`Expected next result ${pct(it.expected)}`}</title>
              </circle>
            </g>
          );
        })}
      </svg>
      <figcaption className="muted small">
        Dot: expected next result. Soft bar: likely range. Dashed line: pass mark. The part of the bar to the right of the line is the chance of passing.
      </figcaption>
    </figure>
  );
}
