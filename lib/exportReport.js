// Shared response analytics + PDF / Word / CSV / Chart PNG export builders.
// Pure JS (no external npm dependencies); works on both Node.js server and browser.

const CHART_HEX = [
  '#6c4cf5',
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#ec4899',
  '#8b5cf6',
  '#14b8a6',
];

function isEmptyVal(v) {
  return v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
}

export function formatAnswerVal(v) {
  if (isEmptyVal(v)) return '—';
  if (Array.isArray(v)) return v.join(', ');
  if (v && typeof v === 'object' && v.url) {
    return `${v.name || 'File'} (${v.url})`;
  }
  if (v && typeof v === 'object' && v.lat !== undefined && v.lng !== undefined) {
    const coords = `${Number(v.lat).toFixed(5)}, ${Number(v.lng).toFixed(5)}`;
    return v.label ? `${v.label} (${coords})` : coords;
  }
  if (v && typeof v === 'object' && ('transactionId' in v || 'screenshot' in v || 'upiId' in v)) {
    const parts = [];
    if (v.amount !== undefined && v.amount !== null && v.amount !== '') {
      parts.push(`INR ${Number(v.amount).toFixed(2).replace(/\.00$/, '')}`);
    }
    if (v.transactionId) parts.push(`UTR: ${v.transactionId}`);
    if (v.screenshot?.url) parts.push(`Screenshot (${v.screenshot.url})`);
    return parts.join(' | ') || 'Payment';
  }
  return String(v);
}

export function formatTimestamp(ms) {
  if (!ms) return '—';
  return new Date(ms).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function sanitizeExportFilename(title, ext) {
  const safe = String(title || 'form')
    .replace(/[^\w\- ]+/g, ' ')
    .trim()
    .replace(/\s+/g, '_')
    .slice(0, 60) || 'responses';
  return `${safe}.${ext}`;
}

export function computeFormAnalytics(form, responses = []) {
  const fields = (form.fields || []).filter((f) => f.type !== 'section');
  const totalSlots = responses.length * fields.length;
  let filledSlots = 0;
  for (const r of responses) {
    for (const f of fields) {
      if (!isEmptyVal(r.answers?.[f.id])) filledSlots += 1;
    }
  }
  const completionPct = totalSlots > 0 ? Math.round((filledSlots / totalSlots) * 100) : 0;
  const latestMs = responses[0]?.submittedAt || null;

  const byDay = new Map();
  for (const r of [...responses].reverse()) {
    if (!r.submittedAt) continue;
    const d = new Date(r.submittedAt);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const label = d.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
    const cur = byDay.get(key) || { key, label, count: 0 };
    cur.count += 1;
    byDay.set(key, cur);
  }
  const days = [...byDay.values()].slice(-14);
  const maxDayCount = Math.max(1, ...days.map((d) => d.count));

  const questions = fields.map((f) => {
    const vals = [];
    for (const r of responses) {
      const v = r.answers?.[f.id];
      if (!isEmptyVal(v)) vals.push(v);
    }
    const label = f.label || 'Untitled question';
    if (!vals.length) {
      return { label, type: f.type, answeredCount: 0, subtitle: null, items: [] };
    }

    if (f.type === 'radio' || f.type === 'dropdown') {
      if (f.type === 'payment') {
      const totalAmt = vals.reduce((s, v) => s + (Number(v?.amount) || 0), 0);
      const counts = new Map();
      vals.forEach((v) => {
        const k = formatAnswerVal(v);
        counts.set(k, (counts.get(k) || 0) + 1);
      });
      const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
      return {
        label,
        type: f.type,
        answeredCount: vals.length,
        subtitle: `Total collected: INR ${totalAmt.toFixed(2).replace(/\.00$/, '')} | Payments: ${vals.length}`,
        items: top.map(([lbl, count]) => ({
          label: lbl,
          count,
          pct: (count / vals.length) * 100,
        })),
      };
    }

    const counts = new Map();
      (f.options || []).forEach((o) => counts.set(o, 0));
      vals.forEach((v) => {
        const k = String(v);
        counts.set(k, (counts.get(k) || 0) + 1);
      });
      return {
        label,
        type: f.type,
        answeredCount: vals.length,
        subtitle: null,
        items: [...counts.entries()].map(([lbl, count]) => ({
          label: lbl,
          count,
          pct: (count / vals.length) * 100,
        })),
      };
    }

    if (f.type === 'checkbox') {
      if (f.type === 'payment') {
      const totalAmt = vals.reduce((s, v) => s + (Number(v?.amount) || 0), 0);
      const counts = new Map();
      vals.forEach((v) => {
        const k = formatAnswerVal(v);
        counts.set(k, (counts.get(k) || 0) + 1);
      });
      const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
      return {
        label,
        type: f.type,
        answeredCount: vals.length,
        subtitle: `Total collected: INR ${totalAmt.toFixed(2).replace(/\.00$/, '')} | Payments: ${vals.length}`,
        items: top.map(([lbl, count]) => ({
          label: lbl,
          count,
          pct: (count / vals.length) * 100,
        })),
      };
    }

    const counts = new Map();
      (f.options || []).forEach((o) => counts.set(o, 0));
      vals.forEach((v) => {
        const arr = Array.isArray(v) ? v : [v];
        arr.forEach((opt) => {
          const k = String(opt);
          counts.set(k, (counts.get(k) || 0) + 1);
        });
      });
      return {
        label,
        type: f.type,
        answeredCount: vals.length,
        subtitle: null,
        items: [...counts.entries()].map(([lbl, count]) => ({
          label: lbl,
          count,
          pct: (count / vals.length) * 100,
        })),
      };
    }

    if (f.type === 'rating') {
      const nums = vals.map(Number).filter((n) => Number.isFinite(n) && n >= 1 && n <= 5);
      const avg = nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
      const items = [5, 4, 3, 2, 1].map((s) => {
        const count = nums.filter((n) => n === s).length;
        return {
          label: `${s} Star${s === 1 ? '' : 's'}`,
          count,
          pct: nums.length ? (count / nums.length) * 100 : 0,
        };
      });
      return {
        label,
        type: f.type,
        answeredCount: vals.length,
        subtitle: `Average rating: ${avg.toFixed(1)} / 5.0`,
        items,
      };
    }

    if (f.type === 'number') {
      const nums = vals.map(Number).filter(Number.isFinite).sort((a, b) => a - b);
      if (!nums.length) {
        return { label, type: f.type, answeredCount: vals.length, subtitle: null, items: [] };
      }
      const sum = nums.reduce((a, b) => a + b, 0);
      const avg = sum / nums.length;
      const distinct = new Map();
      nums.forEach((n) => distinct.set(n, (distinct.get(n) || 0) + 1));
      const top = [...distinct.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
      return {
        label,
        type: f.type,
        answeredCount: vals.length,
        subtitle: `Avg: ${avg.toFixed(2)} | Min: ${nums[0]} | Max: ${nums[nums.length - 1]} | Sum: ${sum.toFixed(2)}`,
        items: top.map(([k, count]) => ({
          label: String(k),
          count,
          pct: (count / nums.length) * 100,
        })),
      };
    }

    if (f.type === 'payment') {
      const totalAmt = vals.reduce((s, v) => s + (Number(v?.amount) || 0), 0);
      const counts = new Map();
      vals.forEach((v) => {
        const k = formatAnswerVal(v);
        counts.set(k, (counts.get(k) || 0) + 1);
      });
      const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
      return {
        label,
        type: f.type,
        answeredCount: vals.length,
        subtitle: `Total collected: INR ${totalAmt.toFixed(2).replace(/\.00$/, '')} | Payments: ${vals.length}`,
        items: top.map(([lbl, count]) => ({
          label: lbl,
          count,
          pct: (count / vals.length) * 100,
        })),
      };
    }

    const counts = new Map();
    vals.forEach((v) => {
      const k = formatAnswerVal(v);
      counts.set(k, (counts.get(k) || 0) + 1);
    });
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
    return {
      label,
      type: f.type,
      answeredCount: vals.length,
      subtitle: null,
      items: top.map(([lbl, count]) => ({
        label: lbl,
        count,
        pct: (count / vals.length) * 100,
      })),
    };
  });

  return {
    totalResponses: Math.max(form.responseCount || 0, responses.length),
    completionPct,
    latestMs,
    days,
    maxDayCount,
    questions,
  };
}

export function buildAnalyticsCsv(form, responses = []) {
  const esc = (v) => {
    let s = String(v ?? '');
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    if (/[",\n\r]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const analytics = computeFormAnalytics(form, responses);
  const rows = [['Question', 'Type', 'Answered', 'Option / Metric', 'Count', 'Percentage']];
  for (const q of analytics.questions) {
    if (!q.items.length) {
      rows.push([q.label, q.type, q.answeredCount, 'No answers', 0, '0%']);
    } else {
      for (const it of q.items) {
        rows.push([q.label, q.type, q.answeredCount, it.label, it.count, `${it.pct.toFixed(1)}%`]);
      }
    }
  }
  return '\uFEFF' + rows.map((r) => r.map(esc).join(',')).join('\r\n');
}

function htmlEsc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function normalizeExportScope({ chartsOnly = false, scope = 'both' } = {}) {
  if (chartsOnly || scope === 'charts') return 'charts';
  if (scope === 'data') return 'data';
  return 'both';
}

export function buildWordDocString(form, responses = [], opts = {}) {
  const mode = normalizeExportScope(opts);
  const includeCharts = mode !== 'data';
  const includeData = mode !== 'charts';
  const analytics = computeFormAnalytics(form, responses);
  const title = form.title || 'Untitled Form';
  const parts = [];
  parts.push('<html xmlns:o="urn:schemas-microsoft-com:office:office"');
  parts.push('      xmlns:w="urn:schemas-microsoft-com:office:word"');
  parts.push('      xmlns="http://www.w3.org/TR/REC-html40">');
  parts.push(`<head><meta charset="utf-8"><title>${htmlEsc(title)}</title>`);
  parts.push(`<style>
    body { font-family: Arial, sans-serif; color: #15132b; margin: 24px; }
    .hero { background: #6c4cf5; color: #ffffff; padding: 18px 22px; border-radius: 10px; }
    .hero h1 { margin: 0 0 6px 0; font-size: 22px; }
    .hero p { margin: 0; font-size: 13px; }
    .kpi-table { width: 100%; border-collapse: collapse; margin: 16px 0; }
    .kpi-table td { border: 1px solid #e4e1f5; padding: 10px 12px; width: 25%; background: #f8f7ff; }
    .kpi-label { font-size: 11px; color: #645f82; display: block; }
    .kpi-val { font-size: 18px; font-weight: bold; color: #15132b; }
    h2 { color: #4c2fe0; font-size: 17px; margin-top: 22px; border-bottom: 2px solid #ede9fe; padding-bottom: 4px; }
    .qbox { border: 1px solid #e4e1f5; padding: 12px; margin-bottom: 12px; background: #ffffff; }
    .qtitle { font-weight: bold; font-size: 14px; margin-bottom: 6px; }
    .bar-table { width: 100%; border-collapse: collapse; font-size: 12px; }
    .bar-table td { padding: 4px 6px; border-bottom: 1px solid #f2f0fb; }
    .track { width: 180px; background: #eeecf8; height: 12px; }
    .fill { height: 12px; }
    .data-table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 10px; }
    .data-table th { background: #ede9fe; color: #15132b; padding: 7px 8px; border: 1px solid #d8d2f8; text-align: left; }
    .data-table td { padding: 6px 8px; border: 1px solid #e4e1f5; vertical-align: top; }
  </style></head><body>`);

  parts.push('<div class="hero">');
  parts.push(`<h1>${htmlEsc(title)}</h1>`);
  if (form.description) parts.push(`<p>${htmlEsc(form.description)}</p>`);
  parts.push(`<p style="margin-top:6px;">Generated ${htmlEsc(formatTimestamp(Date.now()))}</p>`);
  parts.push('</div>');

  parts.push('<table class="kpi-table"><tr>');
  parts.push(`<td><span class="kpi-label">Total Responses</span><span class="kpi-val">${analytics.totalResponses}</span></td>`);
  parts.push(`<td><span class="kpi-label">Questions</span><span class="kpi-val">${(form.fields || []).length}</span></td>`);
  parts.push(`<td><span class="kpi-label">Avg. Completion</span><span class="kpi-val">${analytics.completionPct}%</span></td>`);
  parts.push(`<td><span class="kpi-label">Latest Response</span><span class="kpi-val">${htmlEsc(formatTimestamp(analytics.latestMs))}</span></td>`);
  parts.push('</tr></table>');

  if (includeCharts) {
    parts.push('<h2>Analytics &amp; Visualizations</h2>');
    if (analytics.days.length > 1) {
      parts.push('<div class="qbox"><div class="qtitle">Response Activity (Daily)</div><table class="bar-table">');
      for (const d of analytics.days) {
        const pct = Math.round((d.count / analytics.maxDayCount) * 100);
        parts.push(`<tr><td>${htmlEsc(d.label)}</td><td class="track"><div class="fill" style="width:${pct}%;background:#0ea5e9;"></div></td><td style="width:70px;"><b>${d.count}</b> resp.</td></tr>`);
      }
      parts.push('</table></div>');
    }

    analytics.questions.forEach((q, qi) => {
      parts.push('<div class="qbox">');
      parts.push(`<div class="qtitle">Q${qi + 1}. ${htmlEsc(q.label)} (${q.answeredCount}/${responses.length} answered)</div>`);
      if (q.subtitle) parts.push(`<div style="font-size:12px;color:#645f82;margin-bottom:6px;">${htmlEsc(q.subtitle)}</div>`);
      if (!q.items.length) {
        parts.push('<div style="font-size:12px;color:#645f82;">No responses yet.</div>');
      } else {
        parts.push('<table class="bar-table">');
        q.items.forEach((it, ii) => {
          const col = CHART_HEX[ii % CHART_HEX.length];
          parts.push(`<tr><td>${htmlEsc(it.label)}</td><td class="track"><div class="fill" style="width:${Math.min(100, Math.round(it.pct))}%;background:${col};"></div></td><td style="width:95px;"><b>${it.count}</b> (${it.pct.toFixed(1)}%)</td></tr>`);
        });
        parts.push('</table>');
      }
      parts.push('</div>');
    });
  }

  if (includeData) {
    const fields = (form.fields || []).filter((f) => f.type !== 'section');
    parts.push(`<h2>All Responses (${responses.length})</h2>`);
    parts.push('<table class="data-table"><thead><tr><th>#</th><th>Submitted</th>');
    if (form.settings?.requireSignin) parts.push('<th>Email</th>');
    fields.forEach((f) => parts.push(`<th>${htmlEsc(f.label || 'Untitled')}</th>`));
    parts.push('</tr></thead><tbody>');
    responses.forEach((r, idx) => {
      parts.push(`<tr><td>#${responses.length - idx}</td><td>${htmlEsc(formatTimestamp(r.submittedAt))}</td>`);
      if (form.settings?.requireSignin) parts.push(`<td>${htmlEsc(r.respondentEmail || '—')}</td>`);
      fields.forEach((f) => parts.push(`<td>${htmlEsc(formatAnswerVal(r.answers?.[f.id]))}</td>`));
      parts.push('</tr>');
    });
    parts.push('</tbody></table>');
  }

  parts.push('</body></html>');
  return parts.join('\n');
}

class SimplePdfDoc {
  constructor({ width = 595.28, height = 841.89 } = {}) {
    this.pages = [];
    this.pageSizes = [];
    this.pageImages = [];
    this.images = [];
    this.y = 0;
    this.width = width;
    this.height = height;
    this.newPage(width, height);
  }
  get cur() {
    return this.pages[this.pages.length - 1];
  }
  newPage(width = this.width, height = this.height) {
    this.pages.push([]);
    this.pageSizes.push([width, height]);
    this.pageImages.push(new Set());
    this.width = width;
    this.height = height;
    this.y = height - 34;
  }
  ensureSpace(h) {
    if (this.y - h < 34) this.newPage(this.width, this.height);
  }
  wrapLines(text, maxChars) {
    const out = [];
    const paras = String(text ?? '').replace(/\r/g, '').split('\n');
    for (const para of paras) {
      let rest = para.trim();
      if (!rest) continue;
      while (rest.length) {
        if (rest.length <= maxChars) {
          out.push(rest);
          break;
        }
        let cut = rest.lastIndexOf(' ', maxChars);
        if (cut <= 0) cut = maxChars;
        out.push(rest.slice(0, cut));
        rest = rest.slice(cut).trimStart();
      }
    }
    return out.length ? out : ['-'];
  }
  drawLine(x1, y1, x2, y2, { gray = 0.25, width = 0.7 } = {}) {
    this.cur.push('q');
    this.cur.push(`${gray.toFixed(3)} ${gray.toFixed(3)} ${gray.toFixed(3)} RG ${width.toFixed(2)} w`);
    this.cur.push(`${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`);
    this.cur.push('Q');
  }
  drawBoxCell(x, topY, w, h, { grayFill = null, borderGray = 0.25, lineWidth = 0.6 } = {}) {
    this.cur.push('q');
    if (grayFill !== null && grayFill !== undefined) {
      this.cur.push(`${grayFill.toFixed(3)} ${grayFill.toFixed(3)} ${grayFill.toFixed(3)} rg`);
    }
    this.cur.push(`${borderGray.toFixed(3)} ${borderGray.toFixed(3)} ${borderGray.toFixed(3)} RG ${lineWidth.toFixed(2)} w`);
    const op = grayFill !== null && grayFill !== undefined ? 'B' : 'S';
    this.cur.push(`${x.toFixed(2)} ${(topY - h).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re ${op}`);
    this.cur.push('Q');
  }
  drawTable({ columns, rows, title, subtitle, startOnNewPage = false, pageWidth, pageHeight, emptyMessage = 'No responses recorded yet.' }) {
    if (!columns.length) return;
    const targetW = pageWidth || this.width;
    const targetH = pageHeight || this.height;
    if (startOnNewPage || Math.abs(this.width - targetW) > 1 || Math.abs(this.height - targetH) > 1) {
      if (this.cur.length > 0 || Math.abs(this.width - targetW) > 1) {
        this.newPage(targetW, targetH);
      }
    }

    const margin = 24;
    const availW = this.width - margin * 2;
    const totalWeight = columns.reduce((s, c) => s + (c.weight || 1), 0);
    const colWidths = columns.map((c) => ((c.weight || 1) / totalWeight) * availW);

    const drawHeading = () => {
      if (!title) return;
      this.drawText(title, margin, this.y, { size: 12, bold: true, r: 0, g: 0, b: 0, maxWidth: availW });
      this.y -= 14;
      if (subtitle) {
        this.drawText(subtitle, margin, this.y, { size: 8.5, r: 0.35, g: 0.35, b: 0.35, maxWidth: availW });
        this.y -= 12;
      }
    };

    const drawHeaderRow = () => {
      const hdrLines = columns.map((c, ci) => {
        const maxCh = Math.max(6, Math.floor((colWidths[ci] - 8) / 4.8));
        return this.wrapLines(c.label, maxCh).slice(0, 8);
      });
      const maxLines = Math.max(1, ...hdrLines.map((l) => l.length));
      const rowH = 10 + maxLines * 10.5;
      this.ensureSpace(rowH + 14);
      let cx = margin;
      columns.forEach((_, ci) => {
        const cw = colWidths[ci];
        this.drawBoxCell(cx, this.y, cw, rowH, { grayFill: 0.93, borderGray: 0.15, lineWidth: 0.8 });
        hdrLines[ci].forEach((ln, li) => {
          this.drawText(ln, cx + 4, this.y - 11.5 - li * 10.5, {
            size: 8.5,
            bold: true,
            r: 0,
            g: 0,
            b: 0,
            maxWidth: cw - 8,
            bgGray: 0.93,
          });
        });
        cx += cw;
      });
      this.y -= rowH;
    };

    drawHeading();
    drawHeaderRow();

    if (!rows.length) {
      this.drawBoxCell(margin, this.y, availW, 24, { grayFill: 1, borderGray: 0.3, lineWidth: 0.6 });
      this.drawText(emptyMessage, margin + 6, this.y - 15, { size: 8.5, r: 0.35, g: 0.35, b: 0.35, maxWidth: availW - 12 });
      this.y -= 24;
      return;
    }

    rows.forEach((rowObj, rIdx) => {
      const cellLines = columns.map((c, ci) => {
        const maxCh = Math.max(6, Math.floor((colWidths[ci] - 8) / 4.6));
        return this.wrapLines(c.get(rowObj, rIdx), maxCh).slice(0, 25);
      });
      const maxLines = Math.max(1, ...cellLines.map((l) => l.length));
      const rowH = 9 + maxLines * 10.2;
      if (this.y - rowH < 34) {
        this.newPage(this.width, this.height);
        drawHeading();
        drawHeaderRow();
      }
      let cx = margin;
      columns.forEach((_, ci) => {
        const cw = colWidths[ci];
        this.drawBoxCell(cx, this.y, cw, rowH, { grayFill: 1, borderGray: 0.3, lineWidth: 0.55 });
        cellLines[ci].forEach((ln, li) => {
          this.drawText(ln, cx + 4, this.y - 11 - li * 10.2, {
            size: 8,
            r: 0.05,
            g: 0.05,
            b: 0.05,
            maxWidth: cw - 8,
            bgGray: 1,
          });
        });
        cx += cw;
      });
      this.y -= rowH;
    });
  }
  transliterateSymbols(input) {
    let out = '';
    for (const ch of String(input ?? '')) {
      const code = ch.codePointAt(0);
      if (code === 8212 || code === 8211 || code === 8226 || code === 183) out += '-';
      else if (code === 8216 || code === 8217) out += "'";
      else if (code === 8220 || code === 8221) out += '"';
      else if (code === 8594) out += '->';
      else if (code === 9733) out += '*';
      else if (code === 8377) out += 'Rs. ';
      else if (code === 10003 || code === 10004) out += 'OK';
      else out += ch;
    }
    return out;
  }
  needsUnicodeRender(input) {
    const clean = this.transliterateSymbols(input);
    for (const ch of clean) {
      if (ch.codePointAt(0) > 255) return true;
    }
    return false;
  }
  rasterizeUnicodeLineBrowser(text, { size = 10, bold = false, r = 0, g = 0, b = 0, maxWidth, bgGray = 1 } = {}) {
    if (typeof document === 'undefined') return null;
    try {
      const scale = 2.5;
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      const fontSpec = `${bold ? 'bold ' : ''}${(size * scale).toFixed(1)}px "Noto Sans Devanagari", "Nirmala UI", "Mangal", system-ui, -apple-system, sans-serif`;
      ctx.font = fontSpec;
      const m = ctx.measureText(text);
      const rawW = Math.max(1, Math.ceil(m.width) + 4);
      const rawH = Math.max(1, Math.ceil(size * scale * 1.35));
      canvas.width = rawW;
      canvas.height = rawH;

      const bgByte = Math.max(0, Math.min(255, Math.round(bgGray * 255)));
      ctx.fillStyle = `rgb(${bgByte},${bgByte},${bgByte})`;
      ctx.fillRect(0, 0, rawW, rawH);

      ctx.font = fontSpec;
      ctx.fillStyle = `rgb(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)})`;
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 1, rawH / 2);

      const rgba = ctx.getImageData(0, 0, rawW, rawH).data;
      const gray = new Uint8Array(rawW * rawH);
      for (let i = 0, j = 0; i < gray.length; i++, j += 4) {
        gray[i] = Math.min(255, Math.max(0, (rgba[j] * 299 + rgba[j + 1] * 587 + rgba[j + 2] * 114) / 1000)) | 0;
      }
      const imgIdx = this.images.length;
      this.images.push({ width: rawW, height: rawH, grayBytes: gray });

      let ptW = rawW / scale;
      let ptH = rawH / scale;
      if (maxWidth && maxWidth > 0 && ptW > maxWidth) {
        const ratio = maxWidth / ptW;
        ptW = maxWidth;
        ptH = ptH * ratio;
      }
      return { imgIdx, ptW, ptH };
    } catch {
      return null;
    }
  }
  safeAscii(input) {
    const clean = this.transliterateSymbols(input);
    let out = '';
    for (const ch of clean) {
      const code = ch.codePointAt(0);
      if (code === 92) out += '\\\\';
      else if (code === 40) out += '\\(';
      else if (code === 41) out += '\\)';
      else if (code >= 32 && code <= 126) out += ch;
      else if (code >= 160 && code <= 255) out += ch;
      else out += ' ';
    }
    return out;
  }
  drawRect(x, bottomY, w, h, { r = 0, g = 0, b = 0, stroke = false, borderGray = 0.3 } = {}) {
    this.cur.push('q');
    this.cur.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg`);
    if (stroke) {
      this.cur.push(`${borderGray.toFixed(3)} ${borderGray.toFixed(3)} ${borderGray.toFixed(3)} RG 0.7 w`);
      this.cur.push(`${x.toFixed(2)} ${bottomY.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re B`);
    } else {
      this.cur.push(`${x.toFixed(2)} ${bottomY.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
    }
    this.cur.push('Q');
  }
  drawText(text, x, baselineY, { size = 10, bold = false, r = 0, g = 0, b = 0, maxWidth, bgGray = 1 } = {}) {
    if (this.needsUnicodeRender(text)) {
      const rendered = this.rasterizeUnicodeLineBrowser(this.transliterateSymbols(text), {
        size,
        bold,
        r,
        g,
        b,
        maxWidth,
        bgGray,
      });
      if (rendered) {
        this.pageImages[this.pageImages.length - 1].add(rendered.imgIdx);
        const bottomY = baselineY - rendered.ptH * 0.25;
        this.cur.push('q');
        this.cur.push(`${rendered.ptW.toFixed(2)} 0 0 ${rendered.ptH.toFixed(2)} ${x.toFixed(2)} ${bottomY.toFixed(2)} cm`);
        this.cur.push(`/Im${rendered.imgIdx + 1} Do`);
        this.cur.push('Q');
        return;
      }
    }
    const font = bold ? '/F2' : '/F1';
    const esc = this.safeAscii(text);
    this.cur.push('BT');
    this.cur.push(`${font} ${size.toFixed(1)} Tf`);
    this.cur.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg`);
    this.cur.push(`1 0 0 1 ${x.toFixed(2)} ${baselineY.toFixed(2)} Tm`);
    this.cur.push(`(${esc}) Tj`);
    this.cur.push('ET');
  }
  drawWrappedText(text, x, { size = 9.5, maxChars = 95, maxWidth, r = 0.15, g = 0.15, b = 0.15 } = {}) {
    const paras = String(text ?? '').replace(/\r/g, '').split('\n');
    for (const para of paras) {
      let rest = para.trim();
      while (rest.length) {
        this.ensureSpace(16);
        if (rest.length <= maxChars) {
          this.drawText(rest, x, this.y, { size, r, g, b, maxWidth });
          this.y -= 13;
          break;
        }
        let cut = rest.lastIndexOf(' ', maxChars);
        if (cut <= 0) cut = maxChars;
        this.drawText(rest.slice(0, cut), x, this.y, { size, r, g, b, maxWidth });
        this.y -= 13;
        rest = rest.slice(cut).trimStart();
      }
    }
  }
  buildBytes() {
    const firstImgObjNum = 5 + this.pages.length * 2;
    const rawObjects = [];
    const pageKids = this.pages.map((_, i) => `${5 + i * 2} 0 R`);
    rawObjects.push({ header: '<< /Type /Catalog /Pages 2 0 R >>' });
    rawObjects.push({ header: `<< /Type /Pages /Kids [${pageKids.join(' ')}] /Count ${this.pages.length} >>` });
    rawObjects.push({ header: '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>' });
    rawObjects.push({ header: '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>' });

    for (let i = 0; i < this.pages.length; i++) {
      const contentObjNum = 6 + i * 2;
      const stream = this.pages[i].join('\n');
      const [pw, ph] = this.pageSizes[i] || [595.28, 841.89];
      const imgRefs = [...(this.pageImages[i] || [])]
        .map((idx) => `/Im${idx + 1} ${firstImgObjNum + idx} 0 R`)
        .join(' ');
      const xobjPart = imgRefs ? ` /XObject << ${imgRefs} >>` : '';
      rawObjects.push({
        header: `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw.toFixed(2)} ${ph.toFixed(2)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${xobjPart} >> /Contents ${contentObjNum} 0 R >>`,
      });
      rawObjects.push({
        header: `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
      });
    }

    for (const img of this.images) {
      rawObjects.push({
        header: `<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceGray /BitsPerComponent 8 /Length ${img.grayBytes.length} >>\nstream\n`,
        binaryStream: img.grayBytes,
        footer: '\nendstream',
      });
    }

    const chunks = [];
    let byteLen = 0;
    const pushAscii = (str) => {
      const arr = new Uint8Array(str.length);
      for (let i = 0; i < str.length; i++) arr[i] = str.charCodeAt(i) & 0xff;
      chunks.push(arr);
      byteLen += arr.length;
    };
    const pushRaw = (arr) => {
      chunks.push(arr);
      byteLen += arr.length;
    };

    pushAscii('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    const offsets = [0];
    for (let i = 0; i < rawObjects.length; i++) {
      offsets.push(byteLen);
      const obj = rawObjects[i];
      pushAscii(`${i + 1} 0 obj\n${obj.header}`);
      if (obj.binaryStream) {
        pushRaw(obj.binaryStream);
        pushAscii(obj.footer);
      }
      pushAscii('\nendobj\n');
    }

    const xrefStart = byteLen;
    pushAscii(`xref\n0 ${rawObjects.length + 1}\n`);
    pushAscii('0000000000 65535 f \n');
    for (let i = 1; i < offsets.length; i++) {
      pushAscii(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
    }
    pushAscii(`trailer\n<< /Size ${rawObjects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`);

    const out = new Uint8Array(byteLen);
    let pos = 0;
    for (const c of chunks) {
      out.set(c, pos);
      pos += c.length;
    }
    return out;
  }
}

function computeExcelTablePageSize(columns) {
  if (columns.length <= 4) return { width: 595.28, height: 841.89 };
  const minSum = columns.reduce((s, c) => s + (c.minWidth || 85), 0);
  const width = Math.max(841.89, Math.min(2800, minSum + 48));
  const height = columns.length > 10 ? 720 : 595.28;
  return { width, height };
}

export function buildPdfReportBytes(form, responses = [], opts = {}) {
  const mode = normalizeExportScope(opts);
  const includeCharts = mode !== 'data';
  const includeData = mode !== 'charts';
  const analytics = computeFormAnalytics(form, responses);
  const title = form.title || 'Untitled Form';
  const fields = (form.fields || []).filter((f) => f.type !== 'section');

  const columns = [
    { label: '#', weight: 0.45, minWidth: 32, get: (_, idx) => `#${responses.length - idx}` },
    { label: 'Submitted', weight: 1.1, minWidth: 85, get: (r) => formatTimestamp(r.submittedAt) },
    ...(form.settings?.requireSignin
      ? [{ label: 'Email', weight: 1.3, minWidth: 100, get: (r) => r.respondentEmail || '-' }]
      : []),
    ...fields.map((f, fi) => ({
      label: (f.label || '').trim() || `Q${fi + 1}`,
      weight: f.type === 'long' || f.type === 'payment' || f.type === 'location' ? 1.6 : 1.25,
      minWidth: f.type === 'long' || f.type === 'payment' ? 115 : 88,
      get: (r) => formatAnswerVal(r.answers?.[f.id]),
    })),
  ];

  const tablePageSize = computeExcelTablePageSize(columns);
  const doc = includeCharts
    ? new SimplePdfDoc({ width: 595.28, height: 841.89 })
    : new SimplePdfDoc({ width: tablePageSize.width, height: tablePageSize.height });

  const margin = includeCharts ? 36 : 24;
  doc.drawText(title, margin, doc.y, { size: 15, bold: true, r: 0, g: 0, b: 0 });
  doc.y -= 16;
  doc.drawText(
    `Generated ${formatTimestamp(Date.now())}  |  ${analytics.totalResponses} responses  |  ${fields.length} questions`,
    margin,
    doc.y,
    { size: 9, r: 0.35, g: 0.35, b: 0.35 }
  );
  doc.y -= 10;
  doc.drawLine(margin, doc.y, doc.width - margin, doc.y, { gray: 0.2, width: 0.8 });
  doc.y -= 14;

  if (form.description) {
    doc.drawWrappedText(form.description, margin, {
      size: 9.5,
      maxChars: Math.floor((doc.width - margin * 2) / 5.2),
      r: 0.25,
      g: 0.25,
      b: 0.25,
    });
    doc.y -= 6;
  }

  if (includeCharts) {
    doc.ensureSpace(40);
    doc.drawText('Analytics & Visualizations', margin, doc.y, { size: 12.5, bold: true, r: 0, g: 0, b: 0 });
    doc.y -= 18;

    if (analytics.days.length > 1) {
      doc.ensureSpace(115);
      doc.drawRect(margin, doc.y - 96, doc.width - margin * 2, 98, { r: 1, g: 1, b: 1, stroke: true, borderGray: 0.3 });
      doc.drawText('Response Activity (Recent Days)', margin + 10, doc.y - 14, { size: 10, bold: true, r: 0, g: 0, b: 0 });
      const days = analytics.days;
      const slotW = (doc.width - margin * 2 - 24) / Math.max(1, days.length);
      const barW = Math.min(26, slotW * 0.6);
      for (let i = 0; i < days.length; i++) {
        const d = days[i];
        const bx = margin + 12 + i * slotW + (slotW - barW) / 2;
        const bh = Math.max(6, (d.count / analytics.maxDayCount) * 46);
        doc.drawRect(bx, doc.y - 76, barW, bh, { r: 0.22, g: 0.22, b: 0.22 });
        doc.drawText(String(d.count), bx, doc.y - 76 + bh + 3, { size: 8, bold: true, r: 0, g: 0, b: 0 });
        doc.drawText(d.label.slice(0, 6), bx - 2, doc.y - 89, { size: 7, r: 0.35, g: 0.35, b: 0.35 });
      }
      doc.y -= 108;
    }

    analytics.questions.forEach((q, qi) => {
      const needed = 34 + (q.items.length ? q.items.length * 18 : 16);
      doc.ensureSpace(Math.min(needed, 160));
      doc.drawText(`Q${qi + 1}. ${q.label}  (${q.answeredCount}/${responses.length} answered)`, margin, doc.y, {
        size: 10,
        bold: true,
        r: 0,
        g: 0,
        b: 0,
      });
      doc.y -= 14;
      if (q.subtitle) {
        doc.drawText(q.subtitle, margin + 8, doc.y, { size: 8.5, r: 0.35, g: 0.35, b: 0.35 });
        doc.y -= 13;
      }
      if (!q.items.length) {
        doc.drawText('No responses recorded.', margin + 8, doc.y, { size: 9, r: 0.4, g: 0.4, b: 0.4 });
        doc.y -= 15;
      } else {
        q.items.forEach((it) => {
          doc.ensureSpace(20);
          const lbl = it.label.length > 34 ? `${it.label.slice(0, 31)}...` : it.label;
          doc.drawText(lbl, margin + 8, doc.y, { size: 9, r: 0.1, g: 0.1, b: 0.1 });
          doc.drawRect(245, doc.y - 2, 200, 9, { r: 0.92, g: 0.92, b: 0.92 });
          const fillW = (Math.max(0, Math.min(100, it.pct)) / 100) * 200;
          if (fillW > 0.5) doc.drawRect(245, doc.y - 2, fillW, 9, { r: 0.22, g: 0.22, b: 0.22 });
          doc.drawText(`${it.count} (${it.pct.toFixed(1)}%)`, 455, doc.y, { size: 8.5, bold: true, r: 0.1, g: 0.1, b: 0.1 });
          doc.y -= 16;
        });
      }
      doc.y -= 8;
    });
  }

  if (includeData) {
    doc.drawTable({
      title: `All Responses (${responses.length})`,
      subtitle: `${title} - Questions & Responses`,
      columns,
      rows: responses,
      startOnNewPage: includeCharts,
      pageWidth: tablePageSize.width,
      pageHeight: tablePageSize.height,
    });
  }

  return doc.buildBytes();
}

export function buildSingleResponsePdfBytes(form, response, displayNum = 1) {
  const doc = new SimplePdfDoc({ width: 595.28, height: 841.89 });
  const title = form.title || 'Untitled Form';
  const who = response?.respondentEmail || 'Anonymous';
  const submitted = formatTimestamp(response?.submittedAt);
  const margin = 24;

  doc.drawText(title, margin, doc.y, { size: 15, bold: true, r: 0, g: 0, b: 0 });
  doc.y -= 16;
  doc.drawText(
    `Response #${displayNum}  |  ${who}  |  ${submitted}`,
    margin,
    doc.y,
    { size: 9, r: 0.35, g: 0.35, b: 0.35 }
  );
  doc.y -= 10;
  doc.drawLine(margin, doc.y, doc.width - margin, doc.y, { gray: 0.2, width: 0.8 });
  doc.y -= 14;

  const fields = (form.fields || []).filter((f) => f.type !== 'section');
  const rows = fields.map((f, idx) => ({
    qNo: `Q${idx + 1}`,
    question: (f.label || '').trim() || `Question ${idx + 1}`,
    answer: formatAnswerVal(response?.answers?.[f.id]),
  }));

  doc.drawTable({
    title: 'Response Details',
    columns: [
      { label: 'No.', weight: 0.45, get: (r) => r.qNo },
      { label: 'Question', weight: 2.0, get: (r) => r.question },
      { label: 'Answer', weight: 2.55, get: (r) => r.answer },
    ],
    rows,
    startOnNewPage: false,
    pageWidth: 595.28,
    pageHeight: 841.89,
    emptyMessage: 'No questions in this form.',
  });

  return doc.buildBytes();
}

/** Browser-only: renders a crisp high-DPI PNG image of all form visualizations. */
export async function buildChartsPngBlob(form, responses = []) {
  const analytics = computeFormAnalytics(form, responses);
  const width = 1080;
  let height = 220;
  if (analytics.days.length > 1) height += 200;
  analytics.questions.forEach((q) => {
    height += 78 + (q.subtitle ? 24 : 0) + Math.max(1, q.items.length) * 34;
  });

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.max(420, height);
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f8f7ff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Header
  ctx.fillStyle = '#6c4cf5';
  ctx.fillRect(0, 0, width, 108);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.fillText(form.title || 'Form Analytics', 36, 48);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = '#ede9fe';
  ctx.fillText(
    `${analytics.totalResponses} responses  •  ${(form.fields || []).length} questions  •  ${analytics.completionPct}% completion`,
    36,
    80
  );

  let y = 136;

  // Daily activity chart
  if (analytics.days.length > 1) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(32, y, width - 64, 170);
    ctx.strokeStyle = '#e4e1f5';
    ctx.strokeRect(32, y, width - 64, 170);
    ctx.fillStyle = '#15132b';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText('Response Activity', 50, y + 30);

    const slot = (width - 120) / analytics.days.length;
    const bw = Math.min(44, slot * 0.6);
    analytics.days.forEach((d, i) => {
      const bx = 60 + i * slot + (slot - bw) / 2;
      const bh = Math.max(8, (d.count / analytics.maxDayCount) * 86);
      ctx.fillStyle = '#6c4cf5';
      ctx.fillRect(bx, y + 132 - bh, bw, bh);
      ctx.fillStyle = '#15132b';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillText(String(d.count), bx + 4, y + 126 - bh);
      ctx.fillStyle = '#645f82';
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillText(d.label.slice(0, 6), bx, y + 152);
    });
    y += 192;
  }

  analytics.questions.forEach((q, qi) => {
    const cardH = 56 + (q.subtitle ? 22 : 0) + Math.max(1, q.items.length) * 34;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(32, y, width - 64, cardH);
    ctx.strokeStyle = '#e4e1f5';
    ctx.strokeRect(32, y, width - 64, cardH);

    ctx.fillStyle = '#15132b';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText(`Q${qi + 1}. ${q.label} (${q.answeredCount}/${responses.length})`, 50, y + 30);
    let innerY = y + 48;
    if (q.subtitle) {
      ctx.fillStyle = '#645f82';
      ctx.font = '14px system-ui, sans-serif';
      ctx.fillText(q.subtitle, 50, innerY);
      innerY += 22;
    }
    if (!q.items.length) {
      ctx.fillStyle = '#645f82';
      ctx.font = '14px system-ui, sans-serif';
      ctx.fillText('No responses recorded yet.', 50, innerY + 12);
    } else {
      q.items.forEach((it, ii) => {
        ctx.fillStyle = '#15132b';
        ctx.font = '14px system-ui, sans-serif';
        const lbl = it.label.length > 36 ? `${it.label.slice(0, 33)}...` : it.label;
        ctx.fillText(lbl, 50, innerY + 14);
        ctx.fillStyle = '#eeecf8';
        ctx.fillRect(360, innerY + 2, 520, 16);
        ctx.fillStyle = CHART_HEX[ii % CHART_HEX.length];
        ctx.fillRect(360, innerY + 2, (Math.min(100, it.pct) / 100) * 520, 16);
        ctx.fillStyle = '#15132b';
        ctx.font = 'bold 14px system-ui, sans-serif';
        ctx.fillText(`${it.count} (${it.pct.toFixed(1)}%)`, 895, innerY + 14);
        innerY += 34;
      });
    }
    y += cardH + 18;
  });

  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
}
