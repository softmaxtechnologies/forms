'use client';
import { useMemo, useState } from 'react';
import { formatDateTime, typeLabel } from '@/lib/shared';

function getPreviewSnippet(form, row) {
  if (row.respondentEmail) return row.respondentEmail;
  for (const f of form.fields || []) {
    const v = row.answers?.[f.id];
    if (v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && v.length === 0)) {
      let str;
      if (Array.isArray(v)) str = v.join(', ');
      else if (typeof v === 'object' && ('transactionId' in v || 'screenshot' in v || 'upiId' in v)) {
        str = [v.amount ? `₹${v.amount}` : '', v.transactionId || ''].filter(Boolean).join(' · ') || 'Payment';
      } else if (typeof v === 'object' && v.url) {
        str = v.name || 'File';
      } else if (typeof v === 'object' && v.lat !== undefined) {
        str = v.label || `${Number(v.lat).toFixed(3)}, ${Number(v.lng).toFixed(3)}`;
      } else {
        str = String(v);
      }
      return str.length > 36 ? `${str.slice(0, 36)}…` : str;
    }
  }
  return 'Anonymous';
}

function AnswerDisplay({ field, value }) {
  const empty =
    value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);

  if (empty) {
    return <div className="ind-empty">No answer provided</div>;
  }

  if (field.type === 'radio' || field.type === 'dropdown') {
    const opts = field.options || [];
    const valStr = String(value);
    const inOpts = opts.includes(valStr);
    const list = inOpts ? opts : [...opts, valStr];
    return (
      <div className="ind-choices">
        {list.map((o) => {
          const on = o === valStr;
          return (
            <div key={o} className={`ind-choice ${on ? 'on' : ''}`}>
              <span className="ind-mark round">{on ? '●' : ''}</span>
              <span>{o}</span>
            </div>
          );
        })}
      </div>
    );
  }

  if (field.type === 'checkbox') {
    const selected = Array.isArray(value) ? value : [value];
    const opts = field.options || [];
    const extras = selected.filter((s) => !opts.includes(s));
    const list = [...opts, ...extras];
    return (
      <div className="ind-choices">
        {list.map((o) => {
          const on = selected.includes(o);
          return (
            <div key={o} className={`ind-choice ${on ? 'on' : ''}`}>
              <span className="ind-mark square">{on ? '✓' : ''}</span>
              <span>{o}</span>
            </div>
          );
        })}
      </div>
    );
  }

  if (field.type === 'rating') {
    const n = Number(value) || 0;
    return (
      <div className="ind-rating">
        <div className="ind-stars" aria-label={`${n} out of 5 stars`}>
          {[1, 2, 3, 4, 5].map((s) => (
            <span key={s} className={s <= n ? 'on' : ''}>★</span>
          ))}
        </div>
        <span className="badge">{n} / 5</span>
      </div>
    );
  }

  if (field.type === 'email') {
    return (
      <div className="ind-text-box">
        <a href={`mailto:${String(value)}`}>{String(value)}</a>
      </div>
    );
  }

  if (field.type === 'file' && value && typeof value === 'object' && value.url) {
    const kb = Number(value.size || 0) / 1024;
    const sizeText = kb >= 1024 ? `${(kb / 1024).toFixed(2)} MB` : `${Math.max(1, Math.round(kb))} KB`;
    return (
      <div className="ind-text-box">
        <div>📎 {value.name || 'Uploaded file'} ({sizeText})</div>
        <a href={value.url} target="_blank" rel="noreferrer" style={{ fontSize: 13 }}>
          Open uploaded file in Drive ↗
        </a>
      </div>
    );
  }

  if (field.type === 'location' && value && typeof value === 'object' && value.lat !== undefined) {
    const lat = Number(value.lat).toFixed(5);
    const lng = Number(value.lng).toFixed(5);
    const mapUrl = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}`;
    return (
      <div className="ind-text-box">
        <div>📍 {value.label ? `${value.label} — ` : ''}{lat}, {lng}</div>
        <a href={mapUrl} target="_blank" rel="noreferrer" style={{ fontSize: 13 }}>
          View on map ↗
        </a>
      </div>
    );
  }

  if (field.type === 'payment' && value && typeof value === 'object') {
    return (
      <div className="ind-text-box" style={{ display: 'grid', gap: 6 }}>
        <div>
          💳 <b>Amount:</b> ₹{value.amount ?? '—'}
          {value.upiId ? <span className="muted"> · UPI: {value.upiId}</span> : null}
        </div>
        {value.transactionId && (
          <div>
            <b>Transaction ID / UTR:</b> <code>{value.transactionId}</code>
          </div>
        )}
        {value.screenshot?.url && (
          <div>
            <a href={value.screenshot.url} target="_blank" rel="noreferrer" style={{ fontSize: 13 }}>
              🖼️ View payment screenshot ↗
            </a>
          </div>
        )}
      </div>
    );
  }

  return <div className="ind-text-box pre-line">{String(value)}</div>;
}

export default function IndividualView({
  form,
  rows,
  selectedIndex,
  onSelectIndex,
  onDelete,
  onDownloadPdf,
  busy,
  isSheetOnly,
}) {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows
      .map((row, originalIdx) => ({
        row,
        originalIdx,
        number: rows.length - originalIdx,
        snippet: getPreviewSnippet(form, row),
      }))
      .filter(({ row, snippet }) => {
        if (!q) return true;
        if (snippet.toLowerCase().includes(q)) return true;
        if (row.respondentEmail && row.respondentEmail.toLowerCase().includes(q)) return true;
        return Object.values(row.answers || {}).some((v) => {
          const text = Array.isArray(v)
            ? v.join(' ')
            : v && typeof v === 'object'
              ? `${v.name || ''} ${v.label || ''} ${v.amount || ''} ${v.transactionId || ''} ${v.upiId || ''}`
              : String(v ?? '');
          return text.toLowerCase().includes(q);
        });
      });
  }, [rows, form, search]);

  const currentPos = useMemo(() => {
    const idx = filtered.findIndex((item) => item.originalIdx === selectedIndex);
    return idx >= 0 ? idx : 0;
  }, [filtered, selectedIndex]);

  const activeItem = filtered[currentPos] || null;

  return (
    <div className="ind-layout">
      {/* Left respondent list (desktop/wide tablet) */}
      <aside className="panel ind-sidebar">
        <div className="ind-sidebar-head">
          <b>Respondents ({filtered.length})</b>
          <input
            className="input input-sm"
            placeholder="Search name, email, answer…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="ind-list">
          {filtered.map((item) => {
            const isOn = activeItem?.row.id === item.row.id;
            return (
              <button
                key={item.row.id}
                type="button"
                className={`ind-list-item ${isOn ? 'on' : ''}`}
                onClick={() => onSelectIndex(item.originalIdx)}
              >
                <div className="ind-list-top">
                  <span className="ind-num">#{item.number}</span>
                  <span className="ind-who">{item.snippet}</span>
                </div>
                <div className="ind-date">{formatDateTime(item.row.submittedAt)}</div>
              </button>
            );
          })}
          {filtered.length === 0 && (
            <p className="muted" style={{ padding: 14, fontSize: 13.5 }}>
              No matching responses.
            </p>
          )}
        </div>
      </aside>

      {/* Main single-response viewer */}
      <div className="ind-main">
        <div className="panel resp-nav-bar">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={currentPos <= 0}
            onClick={() => filtered[currentPos - 1] && onSelectIndex(filtered[currentPos - 1].originalIdx)}
          >
            ← Prev
          </button>

          <select
            className="select resp-nav-select"
            value={activeItem ? activeItem.originalIdx : ''}
            onChange={(e) => onSelectIndex(Number(e.target.value))}
            aria-label="Select respondent"
            disabled={!filtered.length}
          >
            {filtered.map((item) => (
              <option key={item.row.id} value={item.originalIdx}>
                #{item.number} · {item.snippet} ({formatDateTime(item.row.submittedAt)})
              </option>
            ))}
          </select>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={currentPos >= filtered.length - 1}
            onClick={() => filtered[currentPos + 1] && onSelectIndex(filtered[currentPos + 1].originalIdx)}
          >
            Next →
          </button>
        </div>

        {/* Mobile search */}
        <div className="ind-mobile-search">
          <input
            className="input input-sm"
            placeholder="Search respondents by name, email or answer…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {!activeItem ? (
          <div className="empty">
            <div className="empty-icon">🔍</div>
            <h3>No matching response</h3>
            <p className="muted">Try clearing your search filter.</p>
          </div>
        ) : (
          <div className="panel ind-sheet">
            <div className="ind-sheet-head">
              <div>
                <div className="ind-sheet-kicker">
                  <span className="badge">Response #{activeItem.number}</span>
                  {activeItem.row.sheetSynced && <span className="badge badge-ok">Synced</span>}
                </div>
                <h3>{activeItem.row.respondentEmail || activeItem.snippet}</h3>
                <p className="muted" style={{ fontSize: 13.5 }}>
                  Submitted {formatDateTime(activeItem.row.submittedAt)}
                </p>
              </div>
              <div className="btn-row" style={{ gap: 6 }}>
                {onDownloadPdf && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={busy}
                    onClick={() => onDownloadPdf(activeItem.row)}
                  >
                    📄 Download PDF
                  </button>
                )}
                {!isSheetOnly && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm ind-del-btn"
                    onClick={() => onDelete(activeItem.row)}
                  >
                    🗑 Delete
                  </button>
                )}
              </div>
            </div>

            <div className="ind-fields">
              {(form.fields || []).filter((f) => f.type !== 'section').map((f, i) => (
                <div key={f.id} className="ind-field">
                  <div className="ind-field-head">
                    <span className="ind-q-idx">Q{i + 1}</span>
                    <span className="ind-q-label">
                      {f.label || 'Untitled question'}
                      {f.required && <em style={{ color: 'var(--danger)', fontStyle: 'normal' }}> *</em>}
                    </span>
                    <span className="ind-q-type">{typeLabel(f.type)}</span>
                  </div>
                  <AnswerDisplay field={f} value={activeItem.row.answers?.[f.id]} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
