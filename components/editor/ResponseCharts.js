'use client';
import { useMemo, useState } from 'react';
import { formatDateTime, typeLabel } from '@/lib/shared';

const PALETTE = [
  '#6c4cf5',
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#ec4899',
  '#8b5cf6',
  '#14b8a6',
  '#f97316',
  '#64748b',
];

function isEmptyVal(v) {
  return v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
}

function respondentTitle(r, fallbackIdx) {
  if (r.respondentEmail) return r.respondentEmail;
  return `Response #${fallbackIdx}`;
}

/* ------------------------------------------------------------------ Donut */
function DonutChart({ items, total }) {
  const [active, setActive] = useState(null);
  const r = 58;
  const c = 2 * Math.PI * r;

  const slices = useMemo(() => {
    let offset = 0;
    return items.map((item, i) => {
      const pct = total > 0 ? item.count / total : 0;
      const len = pct * c;
      const seg = {
        ...item,
        color: PALETTE[i % PALETTE.length],
        pct: Math.round(pct * 1000) / 10,
        dashArray: `${len} ${Math.max(0, c - len)}`,
        dashOffset: -offset,
      };
      offset += len;
      return seg;
    });
  }, [items, total, c]);

  const focused = active !== null ? slices[active] : null;

  return (
    <div className="chart-donut-wrap">
      <div className="chart-donut-svg-box">
        <svg viewBox="0 0 160 160" className="chart-donut-svg" role="img" aria-label="Distribution chart">
          <circle cx="80" cy="80" r={r} fill="none" stroke="#eeecf8" strokeWidth="24" />
          {slices.map((s, i) =>
            s.count > 0 ? (
              <circle
                key={s.label}
                cx="80"
                cy="80"
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth={active === i ? 28 : 24}
                strokeDasharray={s.dashArray}
                strokeDashoffset={s.dashOffset}
                transform="rotate(-90 80 80)"
                className="chart-slice"
                onMouseEnter={() => setActive(i)}
                onMouseLeave={() => setActive(null)}
                onClick={() => setActive((cur) => (cur === i ? null : i))}
              />
            ) : null
          )}
        </svg>
        <div className="chart-donut-center">
          <b>{focused ? `${focused.pct}%` : total}</b>
          <span>{focused ? `${focused.count} resp.` : 'answers'}</span>
        </div>
      </div>

      <div className="chart-legend">
        {slices.map((s, i) => (
          <button
            type="button"
            key={s.label}
            className={`chart-legend-item ${active === i ? 'on' : ''}`}
            onMouseEnter={() => setActive(i)}
            onMouseLeave={() => setActive(null)}
            onClick={() => setActive((cur) => (cur === i ? null : i))}
          >
            <span className="chart-dot" style={{ background: s.color }} />
            <span className="chart-legend-label" title={s.label}>{s.label}</span>
            <span className="chart-legend-val">
              <b>{s.count}</b> <small>({s.pct}%)</small>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Horizontal Bars */
function BarBreakdown({ items, denominator, note }) {
  return (
    <div className="chart-bars">
      {note && <p className="chart-note">{note}</p>}
      {items.map((item, i) => {
        const pct = denominator > 0 ? Math.round((item.count / denominator) * 1000) / 10 : 0;
        const color = item.color || PALETTE[i % PALETTE.length];
        return (
          <div className="chart-bar-row" key={item.label}>
            <div className="chart-bar-top">
              <span className="chart-bar-label" title={item.label}>{item.label}</span>
              <span className="chart-bar-val">
                <b>{item.count}</b> <small>({pct}%)</small>
              </span>
            </div>
            <div className="chart-bar-track">
              <div className="chart-bar-fill" style={{ width: `${Math.min(100, pct)}%`, background: color }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ Rating */
function RatingSummary({ values }) {
  const counts = [5, 4, 3, 2, 1].map((star) => ({
    label: `${star} ★`,
    star,
    count: values.filter((v) => Number(v) === star).length,
    color: star >= 4 ? '#10b981' : star === 3 ? '#f59e0b' : '#ef4444',
  }));
  const sum = values.reduce((a, b) => a + Number(b), 0);
  const avg = values.length ? sum / values.length : 0;

  return (
    <div className="chart-rating-wrap">
      <div className="chart-rating-hero">
        <div className="chart-rating-score">{avg.toFixed(1)}</div>
        <div className="chart-rating-stars" aria-label={`Average ${avg.toFixed(1)} out of 5`}>
          {[1, 2, 3, 4, 5].map((n) => (
            <span key={n} className={avg >= n - 0.35 ? 'on' : ''}>★</span>
          ))}
        </div>
        <div className="muted" style={{ fontSize: 13 }}>
          Average of {values.length} rating{values.length === 1 ? '' : 's'}
        </div>
      </div>
      <div className="chart-rating-bars">
        <BarBreakdown items={counts} denominator={values.length} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Number */
function NumberSummary({ values }) {
  const nums = values.map(Number).filter(Number.isFinite).sort((a, b) => a - b);
  if (!nums.length) return <p className="muted">No numeric responses yet.</p>;

  const sum = nums.reduce((a, b) => a + b, 0);
  const avg = sum / nums.length;
  const min = nums[0];
  const max = nums[nums.length - 1];
  const mid = Math.floor(nums.length / 2);
  const median = nums.length % 2 === 0 ? (nums[mid - 1] + nums[mid]) / 2 : nums[mid];

  const distinct = [...new Set(nums)];
  let buckets = [];
  if (distinct.length <= 8) {
    buckets = distinct.map((v) => ({
      label: String(v),
      count: nums.filter((n) => n === v).length,
    }));
  } else {
    const step = (max - min) / 6 || 1;
    for (let i = 0; i < 6; i++) {
      const lo = min + i * step;
      const hi = i === 5 ? max : min + (i + 1) * step;
      const count = nums.filter((n) => (i === 5 ? n >= lo && n <= hi : n >= lo && n < hi)).length;
      const fmt = (x) => (Number.isInteger(x) ? x : x.toFixed(1));
      buckets.push({ label: `${fmt(lo)} – ${fmt(hi)}`, count });
    }
  }

  const fmtStat = (n) => (Number.isInteger(n) ? n.toLocaleString() : Number(n.toFixed(2)).toLocaleString());

  return (
    <div className="chart-num-wrap">
      <div className="chart-num-kpis">
        <div className="chart-kpi"><span>Average</span><b>{fmtStat(avg)}</b></div>
        <div className="chart-kpi"><span>Median</span><b>{fmtStat(median)}</b></div>
        <div className="chart-kpi"><span>Min</span><b>{fmtStat(min)}</b></div>
        <div className="chart-kpi"><span>Max</span><b>{fmtStat(max)}</b></div>
        <div className="chart-kpi"><span>Sum</span><b>{fmtStat(sum)}</b></div>
      </div>
      <BarBreakdown items={buckets} denominator={nums.length} note="Value distribution" />
    </div>
  );
}

/* ------------------------------------------------------------------ Text / Email / Date */
function formatAnyVal(v) {
  if (v && typeof v === 'object' && !Array.isArray(v) && v.url) {
    return `📎 ${v.name || 'File'} (${v.url})`;
  }
  if (v && typeof v === 'object' && !Array.isArray(v) && v.lat !== undefined && v.lng !== undefined) {
    const coords = `${Number(v.lat).toFixed(5)}, ${Number(v.lng).toFixed(5)}`;
    return v.label ? `📍 ${v.label} (${coords})` : `📍 ${coords}`;
  }
  if (v && typeof v === 'object' && !Array.isArray(v) && ('transactionId' in v || 'screenshot' in v || 'upiId' in v)) {
    const parts = [];
    if (v.amount !== undefined && v.amount !== null && v.amount !== '') parts.push(`₹${v.amount}`);
    if (v.transactionId) parts.push(`UTR: ${v.transactionId}`);
    if (v.screenshot?.url) parts.push(`Screenshot (${v.screenshot.url})`);
    return `💳 ${parts.join(' | ') || 'Payment'}`;
  }
  return String(v);
}

function TextSummary({ entries, fieldType }) {
  const [filter, setFilter] = useState('');

  const grouped = useMemo(() => {
    const map = new Map();
    entries.forEach((e) => {
      const key = formatAnyVal(e.value).trim();
      map.set(key, (map.get(key) || 0) + 1);
    });
    return [...map.entries()]
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count);
  }, [entries]);

  const hasRepeats = grouped.some((g) => g.count > 1);
  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) =>
        String(e.value).toLowerCase().includes(q) ||
        (e.who && e.who.toLowerCase().includes(q))
    );
  }, [entries, filter]);

  return (
    <div className="chart-text-wrap">
      {(fieldType === 'date' || hasRepeats) && grouped.length <= 12 && (
        <div style={{ marginBottom: 14 }}>
          <BarBreakdown
            items={grouped.slice(0, 8)}
            denominator={entries.length}
            note={fieldType === 'date' ? 'Dates submitted' : 'Most frequent answers'}
          />
        </div>
      )}

      {entries.length > 4 && (
        <input
          className="input input-sm chart-text-search"
          placeholder="Filter answers…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      )}

      <div className="chart-text-list">
        {filtered.map((e, i) => (
          <div key={`${e.id}_${i}`} className="chart-text-item">
            <div className="chart-text-val pre-line">{formatAnyVal(e.value)}</div>
            <div className="chart-text-meta">
              <span>{e.who}</span>
              <span>{formatDateTime(e.submittedAt)}</span>
            </div>
          </div>
        ))}
        {filtered.length === 0 && <p className="muted" style={{ fontSize: 13.5 }}>No matching answers.</p>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Question Card Wrapper */
function QuestionChartCard({ field, index, rows }) {
  const entries = useMemo(() => {
    const list = [];
    rows.forEach((r, idx) => {
      const val = r.answers?.[field.id];
      if (!isEmptyVal(val)) {
        list.push({
          id: r.id,
          value: val,
          submittedAt: r.submittedAt,
          who: respondentTitle(r, rows.length - idx),
        });
      }
    });
    return list;
  }, [rows, field.id]);

  let body = null;
  if (entries.length === 0) {
    body = <p className="muted" style={{ fontSize: 14 }}>No responses for this question yet.</p>;
  } else if (field.type === 'radio' || field.type === 'dropdown') {
    const counts = new Map();
    (field.options || []).forEach((o) => counts.set(o, 0));
    entries.forEach((e) => {
      const k = String(e.value);
      counts.set(k, (counts.get(k) || 0) + 1);
    });
    const items = [...counts.entries()].map(([label, count]) => ({ label, count }));
    body = <DonutChart items={items} total={entries.length} />;
  } else if (field.type === 'checkbox') {
    const counts = new Map();
    (field.options || []).forEach((o) => counts.set(o, 0));
    entries.forEach((e) => {
      const arr = Array.isArray(e.value) ? e.value : [e.value];
      arr.forEach((opt) => {
        const k = String(opt);
        counts.set(k, (counts.get(k) || 0) + 1);
      });
    });
    const items = [...counts.entries()].map(([label, count]) => ({ label, count }));
    body = (
      <BarBreakdown
        items={items}
        denominator={entries.length}
        note="Respondents could select multiple options (% of respondents who answered)"
      />
    );
  } else if (field.type === 'rating') {
    body = <RatingSummary values={entries.map((e) => e.value)} />;
  } else if (field.type === 'number') {
    body = <NumberSummary values={entries.map((e) => e.value)} />;
  } else if (field.type === 'payment') {
    const totalCollected = entries.reduce((sum, e) => sum + (Number(e.value?.amount) || 0), 0);
    body = (
      <div className="chart-num-wrap">
        <div className="chart-num-kpis">
          <div className="chart-kpi"><span>Total Collected</span><b>₹{totalCollected.toLocaleString('en-IN')}</b></div>
          <div className="chart-kpi"><span>Payments</span><b>{entries.length}</b></div>
        </div>
        <TextSummary entries={entries} fieldType={field.type} />
      </div>
    );
  } else {
    body = <TextSummary entries={entries} fieldType={field.type} />;
  }

  return (
    <section className="panel chart-card">
      <div className="chart-card-head">
        <div>
          <div className="chart-q-kicker">
            <span>Q{index + 1}</span>
            <span className="badge">{typeLabel(field.type)}</span>
          </div>
          <h3>{field.label || 'Untitled question'}</h3>
        </div>
        <span className="chart-resp-pill">
          {entries.length} / {rows.length} answered
        </span>
      </div>
      {body}
    </section>
  );
}

/* ------------------------------------------------------------------ Summary View */
export function SummaryView({ form, rows, total, onExport, busy }) {
  const answerFields = useMemo(
    () => (form.fields || []).filter((f) => f.type !== 'section'),
    [form.fields]
  );
  const stats = useMemo(() => {
    const fields = answerFields;
    const totalSlots = rows.length * fields.length;
    let filledSlots = 0;
    rows.forEach((r) => {
      fields.forEach((f) => {
        if (!isEmptyVal(r.answers?.[f.id])) filledSlots += 1;
      });
    });
    const completionPct = totalSlots > 0 ? Math.round((filledSlots / totalSlots) * 100) : 0;
    const latest = rows[0]?.submittedAt || null;

    // Group by calendar day for activity chart
    const byDay = new Map();
    [...rows].reverse().forEach((r) => {
      if (!r.submittedAt) return;
      const d = new Date(r.submittedAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const label = d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
      const cur = byDay.get(key) || { key, label, count: 0 };
      cur.count += 1;
      byDay.set(key, cur);
    });
    const days = [...byDay.values()].slice(-14);
    const maxDay = Math.max(1, ...days.map((d) => d.count));

    return { completionPct, latest, days, maxDay };
  }, [answerFields, rows]);

  return (
    <div className="summary-stack">
      {onExport && (
        <div className="btn-row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onExport('png', 'charts')} disabled={busy}>
            🖼️ Export Charts PNG
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onExport('pdf', 'charts')} disabled={busy}>
            📄 Charts PDF
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onExport('doc', 'charts')} disabled={busy}>
            📝 Charts Word
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onExport('csv', 'charts')} disabled={busy}>
            📊 Analytics CSV
          </button>
        </div>
      )}
      <div className="summary-kpis">
        <div className="stat">
          <span>Total responses</span>
          <b>{total}</b>
        </div>
        <div className="stat">
          <span>Questions</span>
          <b>{answerFields.length}</b>
        </div>
        <div className="stat">
          <span>Avg. completion</span>
          <b>{stats.completionPct}%</b>
        </div>
        <div className="stat">
          <span>Latest response</span>
          <b className="stat-sm">{stats.latest ? formatDateTime(stats.latest) : '—'}</b>
        </div>
      </div>

      {stats.days.length > 1 && (
        <section className="panel">
          <div className="chart-card-head" style={{ marginBottom: 14 }}>
            <div>
              <h3>Response activity</h3>
              <p className="muted" style={{ fontSize: 13.5 }}>Submissions over recent active days</p>
            </div>
          </div>
          <div className="activity-bars">
            {stats.days.map((d) => {
              const h = Math.max(10, Math.round((d.count / stats.maxDay) * 100));
              return (
                <div className="activity-col" key={d.key} title={`${d.label}: ${d.count} response${d.count === 1 ? '' : 's'}`}>
                  <span className="activity-count">{d.count}</span>
                  <div className="activity-track">
                    <div className="activity-fill" style={{ height: `${h}%` }} />
                  </div>
                  <span className="activity-date">{d.label}</span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {(form.fields || []).filter((f) => f.type !== 'section').map((f, i) => (
        <QuestionChartCard key={f.id} field={f} index={i} rows={rows} />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ Question-by-Question View */
export function QuestionView({ form, rows, onJumpIndividual }) {
  const fields = (form.fields || []).filter((f) => f.type !== 'section');
  const [qIdx, setQIdx] = useState(0);
  const safeIdx = Math.min(qIdx, Math.max(0, fields.length - 1));
  const field = fields[safeIdx];

  const grouped = useMemo(() => {
    if (!field) return [];
    const map = new Map();
    rows.forEach((r, rowIdx) => {
      const val = r.answers?.[field.id];
      if (isEmptyVal(val)) return;
      const items = Array.isArray(val) ? val : [val];
      items.forEach((single) => {
        const key = formatAnyVal(single);
        if (!map.has(key)) map.set(key, { answer: key, occurrences: [] });
        map.get(key).occurrences.push({ rowIdx, row: r });
      });
    });
    return [...map.values()].sort((a, b) => b.occurrences.length - a.occurrences.length);
  }, [field, rows]);

  if (!field) return null;

  return (
    <div className="summary-stack">
      <div className="panel resp-nav-bar">
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={safeIdx <= 0}
          onClick={() => setQIdx((i) => Math.max(0, i - 1))}
        >
          ← Prev question
        </button>

        <select
          className="select resp-nav-select"
          value={safeIdx}
          onChange={(e) => setQIdx(Number(e.target.value))}
          aria-label="Select question"
        >
          {fields.map((f, i) => (
            <option key={f.id} value={i}>
              Q{i + 1}: {f.label || 'Untitled question'}
            </option>
          ))}
        </select>

        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={safeIdx >= fields.length - 1}
          onClick={() => setQIdx((i) => Math.min(fields.length - 1, i + 1))}
        >
          Next question →
        </button>
      </div>

      <section className="panel">
        <div className="chart-card-head">
          <div>
            <div className="chart-q-kicker">
              <span>Question {safeIdx + 1} of {fields.length}</span>
              <span className="badge">{typeLabel(field.type)}</span>
            </div>
            <h3>{field.label || 'Untitled question'}</h3>
            {field.description && <p className="muted" style={{ fontSize: 13.5, marginTop: 4 }}>{field.description}</p>}
          </div>
        </div>

        {grouped.length === 0 ? (
          <p className="muted">No answers recorded for this question.</p>
        ) : (
          <div className="q-grouped-list">
            {grouped.map((g) => (
              <div key={g.answer} className="q-grouped-card">
                <div className="q-grouped-head">
                  <div className="q-grouped-ans pre-line">
                    {field.type === 'rating' ? `${'★'.repeat(Number(g.answer))}${'☆'.repeat(5 - Number(g.answer))} (${g.answer}/5)` : g.answer}
                  </div>
                  <span className="badge">{g.occurrences.length} {g.occurrences.length === 1 ? 'response' : 'responses'}</span>
                </div>
                <div className="q-grouped-who">
                  {g.occurrences.map(({ rowIdx, row }) => (
                    <button
                      key={row.id}
                      type="button"
                      className="q-who-chip"
                      onClick={() => onJumpIndividual(rowIdx)}
                      title="Open this person's full response"
                    >
                      {row.respondentEmail || `#${rows.length - rowIdx}`} · {formatDateTime(row.submittedAt)} ↗
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
