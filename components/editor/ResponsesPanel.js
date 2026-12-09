'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '../AuthProvider';
import { useToast } from '../Toast';
import { apiFetch, downloadFile, fetchExportBlob } from '@/lib/api';
import { formatDateTime } from '@/lib/shared';
import {
  buildChartsPngBlob,
  buildPdfReportBytes,
  buildSingleResponsePdfBytes,
  sanitizeExportFilename,
} from '@/lib/exportReport';
import { SummaryView, QuestionView } from './ResponseCharts';
import IndividualView from './IndividualResponse';

function show(v) {
  if (v === undefined || v === null || v === '') return <span className="dash">—</span>;
  if (Array.isArray(v)) return v.join(', ');
  if (v && typeof v === 'object' && v.url) {
    return (
      <a href={v.url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
        📎 {v.name || 'File'} ↗
      </a>
    );
  }
  if (v && typeof v === 'object' && v.lat !== undefined && v.lng !== undefined) {
    const coords = `${Number(v.lat).toFixed(5)}, ${Number(v.lng).toFixed(5)}`;
    return v.label ? `${v.label} (${coords})` : coords;
  }
  if (v && typeof v === 'object' && ('transactionId' in v || 'screenshot' in v || 'upiId' in v)) {
    const amt = v.amount !== undefined && v.amount !== null && v.amount !== '' ? `₹${v.amount}` : '';
    const txn = v.transactionId ? `UTR: ${v.transactionId}` : '';
    const label = [amt, txn].filter(Boolean).join(' · ') || 'Payment';
    return (
      <span>
        {label}
        {v.screenshot?.url && (
          <>
            {' · '}
            <a href={v.screenshot.url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
              🖼️ Screenshot ↗
            </a>
          </>
        )}
      </span>
    );
  }
  return String(v);
}

const SUB_TABS = [
  { key: 'summary', label: 'Summary', icon: '📊' },
  { key: 'question', label: 'Question', icon: '❓' },
  { key: 'individual', label: 'Individual', icon: '👤' },
  { key: 'table', label: 'Table', icon: '📋' },
];

export default function ResponsesPanel({ form, onCountChange }) {
  const { profile, activePlan } = useAuth();
  const canExport = !!(profile?.isAdmin || activePlan?.features?.canExportExcelCsv);
  const canViewAnalytics = !!(profile?.isAdmin || activePlan?.features?.canViewResponses);
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState('summary');
  const [exportScope, setExportScope] = useState(canViewAnalytics ? 'both' : 'data');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [tableSearch, setTableSearch] = useState('');
  const isSheetOnly = form.settings?.storageMode === 'sheet';
  const onCountChangeRef = useRef(onCountChange);
  onCountChangeRef.current = onCountChange;

  const load = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/forms/${form.id}/responses`);
      setRows(res.responses);
      setTotal(res.total);
      onCountChangeRef.current?.(res.total);
    } catch (e) {
      toast(e.message, 'error');
      setRows([]);
    }
  }, [form.id, toast]);

  useEffect(() => {
    load();
  }, [load]);

  async function remove(row) {
    if (!window.confirm('Delete this response? This cannot be undone.')) return;
    try {
      const res = await apiFetch(`/api/forms/${form.id}/responses?rid=${row.id}`, { method: 'DELETE' });
      setRows((list) => {
        const next = list.filter((r) => r.id !== row.id);
        setSelectedIndex((idx) => Math.min(idx, Math.max(0, next.length - 1)));
        return next;
      });
      setTotal((t) => {
        const nextTotal = Math.max(0, t - 1);
        onCountChange?.(nextTotal);
        return nextTotal;
      });
      if (res.sheetError) toast(res.sheetError, 'error');
      else toast('Response deleted.', 'success');
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  async function getFileBlob(format, explicitScope) {
    const scope = explicitScope || (canViewAnalytics ? exportScope : 'data');
    if (format === 'png') {
      const blob = await buildChartsPngBlob(form, rows || []);
      if (!blob) throw new Error('Could not generate charts image.');
      const name = sanitizeExportFilename(`${form.title || 'form'}_charts`, 'png');
      return { blob, name };
    }
    if (format === 'pdf' && rows !== null) {
      const bytes = buildPdfReportBytes(form, rows, { scope });
      const suffix = scope === 'charts' ? '_charts' : (scope === 'data' ? '_data' : '');
      const name = sanitizeExportFilename(`${form.title || 'form'}${suffix}`, 'pdf');
      return { blob: new Blob([bytes], { type: 'application/pdf' }), name };
    }
    const qs = `format=${format}&scope=${scope}`;
    const ext = format === 'doc' ? 'doc' : format;
    return fetchExportBlob(`/api/forms/${form.id}/export?${qs}`, `responses.${ext}`);
  }

  async function dl(format, explicitScope) {
    if (!canExport) {
      toast('Upgrade your plan to download Excel / CSV / PDF / Word files.', 'info');
      return;
    }
    const scope = explicitScope || (canViewAnalytics ? exportScope : 'data');
    if (scope === 'charts' && !canViewAnalytics) {
      toast('Upgrade your plan to export Analytics & Charts.', 'info');
      return;
    }
    setBusy(true);
    try {
      if (format === 'png' || (format === 'pdf' && rows !== null)) {
        const { blob, name } = await getFileBlob(format, format === 'png' ? 'charts' : scope);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        toast(`${name} downloaded ✓`, 'success');
        return;
      }
      const qs = `format=${format}&scope=${scope}`;
      const ext = format === 'doc' ? 'doc' : format;
      const name = await downloadFile(`/api/forms/${form.id}/export?${qs}`, `responses.${ext}`);
      toast(`${name || `responses.${ext}`} downloaded ✓`, 'success');
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function shareExport(format = 'pdf') {
    if (!canExport) {
      toast('Upgrade your plan to export & share files.', 'info');
      return;
    }
    const scope = canViewAnalytics ? exportScope : 'data';
    setBusy(true);
    try {
      const { blob, name } = await getFileBlob(format, scope);
      const mime =
        format === 'pdf'
          ? 'application/pdf'
          : format === 'png'
            ? 'image/png'
            : format === 'csv'
              ? 'text/csv'
              : 'application/octet-stream';
      const file = new File([blob], name, { type: mime });
      if (typeof navigator !== 'undefined' && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: `${form.title || 'Softmax Form'} Report`,
          text: `${form.title || 'Softmax Form'} (${total} responses)`,
        });
        toast(`Shared ${name} ✓`, 'success');
        return;
      }
      await dl(format, scope);
      const waText = encodeURIComponent(`Sharing ${form.title || 'Softmax Form'} report (${total} responses). Downloaded ${name} to attach.`);
      window.open(`https://wa.me/?text=${waText}`, '_blank', 'noopener,noreferrer');
    } catch (e) {
      if (e?.name !== 'AbortError') toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function downloadSinglePdf(row) {
    if (!canExport) {
      toast('Upgrade your plan to download PDF files.', 'info');
      return;
    }
    setBusy(true);
    try {
      if (rows !== null) {
        const idx = rows.findIndex((r) => r.id === row.id);
        const displayNum = idx >= 0 ? rows.length - idx : 1;
        const bytes = buildSingleResponsePdfBytes(form, row, displayNum);
        const name = sanitizeExportFilename(`${form.title || 'response'}_response_${displayNum}`, 'pdf');
        const blob = new Blob([bytes], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        toast(`${name} downloaded ✓`, 'success');
        return;
      }
      const qs = `format=pdf&rid=${encodeURIComponent(row.id)}`;
      const name = await downloadFile(`/api/forms/${form.id}/export?${qs}`, `response_${row.id}.pdf`);
      toast(`${name || 'response.pdf'} downloaded ✓`, 'success');
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  const jumpToIndividual = (rowIdx) => {
    setSelectedIndex(rowIdx);
    setView('individual');
  };

  const filteredTableRows = useMemo(() => {
    if (!rows) return [];
    const q = tableSearch.trim().toLowerCase();
    return rows
      .map((r, idx) => ({ row: r, idx }))
      .filter(({ row }) => {
        if (!q) return true;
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
  }, [rows, tableSearch]);

  return (
    <div className="editor-col wide">
      <div className="resp-head">
        <div>
          <h2>
            {total} {total === 1 ? 'response' : 'responses'}
          </h2>
          <p className="muted">
            {isSheetOnly ? 'Live from your Local Drive · newest first' : 'Newest first · showing up to 500'}
          </p>
        </div>
        <div className="btn-row" style={{ flexWrap: 'wrap', gap: 6 }}>
          <button className="btn btn-ghost btn-sm" onClick={load}>
            ↻ Refresh
          </button>
          {form.sheetUrl && (
            <a className="btn btn-ghost btn-sm" href={form.sheetUrl} target="_blank" rel="noreferrer">
              Open Local Drive ↗
            </a>
          )}
          <div className="resp-subtabs" style={{ margin: 0 }} role="group" aria-label="Export content option">
            {[
              { key: 'both', label: 'With Chart & Data' },
              { key: 'charts', label: 'With Chart' },
              { key: 'data', label: 'With Data' },
            ].map((opt) => {
              const lockedChart = opt.key !== 'data' && !canViewAnalytics;
              const active = (canViewAnalytics ? exportScope : 'data') === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  className={`resp-subtab ${active ? 'on' : ''}`}
                  style={{ padding: '5px 10px', fontSize: 12 }}
                  onClick={() => {
                    if (lockedChart) {
                      toast('Charts require View Responses in your plan.', 'info');
                      return;
                    }
                    setExportScope(opt.key);
                  }}
                >
                  {lockedChart ? '🔒 ' : ''}{opt.label}
                </button>
              );
            })}
          </div>
          {form.sheetUrl && (
            <button className="btn btn-ghost btn-sm" onClick={() => dl('xlsx')} disabled={busy}>
              Excel
            </button>
          )}
          <button className="btn btn-ghost btn-sm" onClick={() => dl('csv')} disabled={busy}>
            CSV
          </button>
          <button className="btn btn-ghost btn-sm" onClick={() => dl('pdf')} disabled={busy}>
            PDF
          </button>
          <button className="btn btn-ghost btn-sm" onClick={() => dl('doc')} disabled={busy}>
            Word
          </button>
          <button className="btn btn-ghost btn-sm" onClick={() => shareExport('pdf')} disabled={busy}>
            ↗ Share PDF
          </button>
          {rows && rows.length > 0 && canViewAnalytics && (
            <button className="btn btn-primary btn-sm" onClick={() => dl('png', 'charts')} disabled={busy}>
              📊 Charts PNG
            </button>
          )}
        </div>
      </div>

      {rows === null ? (
        <div className="center-screen small">
          <div className="spinner" />
        </div>
      ) : rows.length === 0 ? (
        <div className="empty">
          <div className="empty-icon">📭</div>
          <h3>No responses yet</h3>
          <p className="muted">Share your form and answers will appear here with charts and individual breakdowns.</p>
        </div>
      ) : (
        <>
          <div className="resp-subtabs" role="tablist" aria-label="Response views">
            {SUB_TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={view === t.key}
                className={`resp-subtab ${view === t.key ? 'on' : ''}`}
                onClick={() => setView(t.key)}
              >
                <span aria-hidden="true">{t.icon}</span> {t.label}
              </button>
            ))}
          </div>

          {view === 'summary' &&
            (canViewAnalytics ? (
              <SummaryView form={form} rows={rows} total={total} onExport={(fmt, scope) => dl(fmt, scope)} busy={busy} />
            ) : (
              <div className="banner banner-warn">
                <div className="banner-icon">📊</div>
                <div className="banner-text">
                  <b>Summary charts require View Responses in your plan</b>
                  <span>You can still read saved responses in the Table tab anytime.</span>
                </div>
                <Link href="/plans" className="btn btn-primary btn-sm">View Plans</Link>
              </div>
            ))}

          {view === 'question' &&
            (canViewAnalytics ? (
              <QuestionView form={form} rows={rows} onJumpIndividual={jumpToIndividual} />
            ) : (
              <div className="banner banner-warn">
                <div className="banner-icon">📊</div>
                <div className="banner-text">
                  <b>Question charts require View Responses in your plan</b>
                  <span>Switch to the Table tab to read saved answers.</span>
                </div>
                <Link href="/plans" className="btn btn-primary btn-sm">View Plans</Link>
              </div>
            ))}

          {view === 'individual' && (
            <IndividualView
              form={form}
              rows={rows}
              selectedIndex={selectedIndex}
              onSelectIndex={setSelectedIndex}
              onDelete={remove}
              onDownloadPdf={downloadSinglePdf}
              busy={busy}
              isSheetOnly={isSheetOnly}
            />
          )}

          {view === 'table' && (
            <div className="summary-stack">
              <div className="resp-table-bar">
                <input
                  className="input input-sm"
                  placeholder="Search responses in table…"
                  value={tableSearch}
                  onChange={(e) => setTableSearch(e.target.value)}
                />
                <span className="muted" style={{ fontSize: 13 }}>
                  Click any row to view full individual response
                </span>
              </div>

              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Submitted</th>
                      {form.settings.requireSignin && <th>Respondent</th>}
                      {form.fields.filter((f) => f.type !== 'section').map((f) => (
                        <th key={f.id}>{f.label || 'Untitled'}</th>
                      ))}
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTableRows.map(({ row: r, idx }) => (
                      <tr
                        key={r.id}
                        className="table-row-clickable"
                        onClick={() => jumpToIndividual(idx)}
                      >
                        <td className="nowrap muted">#{rows.length - idx}</td>
                        <td className="nowrap">{formatDateTime(r.submittedAt)}</td>
                        {form.settings.requireSignin && <td>{show(r.respondentEmail)}</td>}
                        {form.fields.filter((f) => f.type !== 'section').map((f) => (
                          <td
                            key={f.id}
                            title={
                              Array.isArray(r.answers?.[f.id])
                                ? r.answers[f.id].join(', ')
                                : String(r.answers?.[f.id] ?? '')
                            }
                          >
                            {show(r.answers?.[f.id])}
                          </td>
                        ))}
                        <td className="nowrap" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className="icon-btn"
                            title="Inspect individual response"
                            onClick={() => jumpToIndividual(idx)}
                          >
                            👁
                          </button>
                          {!isSheetOnly && (
                            <button
                              type="button"
                              className="icon-btn danger"
                              title="Delete response"
                              onClick={() => remove(r)}
                            >
                              🗑
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
