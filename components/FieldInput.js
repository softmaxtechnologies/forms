'use client';
import { useEffect, useRef, useState } from 'react';
import { uploadFormData } from '@/lib/api';
import { buildFormUpiUri } from '@/lib/shared';
import QrCodeSvg from './QrCodeSvg';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function formatLocText(val) {
  if (!val || typeof val !== 'object') return '';
  const lat = Number(val.lat);
  const lng = Number(val.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return '';
  const coords = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  return val.label ? `${val.label} (${coords})` : coords;
}

function LocationPicker({ value, onChange, locationMode = 'any' }) {
  const mapElRef = useRef(null);
  const mapInstRef = useRef(null);
  const markerRef = useRef(null);
  const currentOnly = locationMode === 'current_only';
  const currentOnlyRef = useRef(currentOnly);
  currentOnlyRef.current = currentOnly;
  const [locating, setLocating] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [geoErr, setGeoErr] = useState('');

  const curLat = value && Number.isFinite(Number(value.lat)) ? Number(value.lat) : 28.6139;
  const curLng = value && Number.isFinite(Number(value.lng)) ? Number(value.lng) : 77.209;
  const hasPicked = !!(value && Number.isFinite(Number(value.lat)) && Number.isFinite(Number(value.lng)));

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    let alive = true;

    const ensureLeaflet = async () => {
      if (!document.getElementById('leaflet-css')) {
        const link = document.createElement('link');
        link.id = 'leaflet-css';
        link.rel = 'stylesheet';
        link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
        document.head.appendChild(link);
      }
      if (!window.L) {
        await new Promise((resolve, reject) => {
          const existing = document.getElementById('leaflet-js');
          if (existing) {
            existing.addEventListener('load', resolve);
            existing.addEventListener('error', reject);
            return;
          }
          const s = document.createElement('script');
          s.id = 'leaflet-js';
          s.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
          s.async = true;
          s.onload = resolve;
          s.onerror = reject;
          document.body.appendChild(s);
        }).catch(() => {});
      }
      if (!alive || !window.L || !mapElRef.current || mapInstRef.current) return;

      const L = window.L;
      const map = L.map(mapElRef.current).setView([curLat, curLng], hasPicked ? 15 : 5);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap',
      }).addTo(map);

      const attachMarker = (lat, lng) => {
        markerRef.current = L.marker([lat, lng], { draggable: !currentOnlyRef.current }).addTo(map);
        markerRef.current.on('dragend', (ev) => {
          if (currentOnlyRef.current) return;
          const pos = ev.target.getLatLng();
          onChange({ lat: Number(pos.lat.toFixed(6)), lng: Number(pos.lng.toFixed(6)) });
        });
      };

      const setPin = (lat, lng, label) => {
        if (!markerRef.current) {
          attachMarker(lat, lng);
        } else {
          markerRef.current.setLatLng([lat, lng]);
        }
        onChange({
          lat: Number(lat.toFixed(6)),
          lng: Number(lng.toFixed(6)),
          ...(label ? { label } : {}),
        });
      };

      if (hasPicked) {
        attachMarker(curLat, curLng);
      }

      map.on('click', (e) => {
        if (currentOnlyRef.current) return;
        setGeoErr('');
        setPin(e.latlng.lat, e.latlng.lng);
      });

      mapInstRef.current = map;
      setMapReady(true);
    };

    ensureLeaflet();
    return () => {
      alive = false;
      if (mapInstRef.current) {
        mapInstRef.current.remove();
        mapInstRef.current = null;
        markerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!mapReady || !mapInstRef.current || !window.L) return;
    if (markerRef.current?.dragging) {
      if (currentOnly) markerRef.current.dragging.disable();
      else markerRef.current.dragging.enable();
    }
    if (!hasPicked) return;
    const L = window.L;
    if (!markerRef.current) {
      markerRef.current = L.marker([curLat, curLng], { draggable: !currentOnly }).addTo(mapInstRef.current);
      markerRef.current.on('dragend', (ev) => {
        if (currentOnlyRef.current) return;
        const pos = ev.target.getLatLng();
        onChange({ lat: Number(pos.lat.toFixed(6)), lng: Number(pos.lng.toFixed(6)) });
      });
    } else {
      markerRef.current.setLatLng([curLat, curLng]);
    }
    mapInstRef.current.setView([curLat, curLng], Math.max(mapInstRef.current.getZoom(), 14));
  }, [curLat, curLng, hasPicked, mapReady, currentOnly, onChange]);

  const useCurrentLocation = () => {
    setGeoErr('');
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoErr(
        currentOnly
          ? 'Location access is not supported in this browser.'
          : 'Location access is not supported in this browser. Click on the map to choose.'
      );
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        onChange({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          label: 'Current location',
        });
      },
      (err) => {
        setLocating(false);
        setGeoErr(
          currentOnly
            ? err.message || 'Could not get current location. Please allow GPS / location permission and try again.'
            : err.message || 'Could not get current location. Tap on the map instead.'
        );
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  };

  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <div className="btn-row">
        <button type="button" className="btn btn-ghost btn-sm" onClick={useCurrentLocation} disabled={locating}>
          {locating ? 'Locating…' : '📍 Use current location'}
        </button>
        {hasPicked && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(null)}>
            Clear
          </button>
        )}
      </div>

      <div
        ref={mapElRef}
        style={{
          width: '100%',
          height: 240,
          borderRadius: 12,
          border: '1.5px solid var(--line-2)',
          background: '#eeecf8',
          overflow: 'hidden',
        }}
      />

      {geoErr && <p className="q-err">{geoErr}</p>}

      <div style={{ fontSize: 13 }} className="muted">
        {currentOnly
          ? hasPicked
            ? `Current location: ${formatLocText(value)} · Map selection is disabled.`
            : 'Click "Use current location" to capture your current GPS location (map selection is disabled).'
          : hasPicked
            ? `Selected: ${formatLocText(value)} · Tap anywhere on the map or drag the pin to adjust.`
            : 'Tap anywhere on the map or click "Use current location".'}
      </div>
    </div>
  );
}

function FileUploadPicker({ formId, field, value, onChange }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const maxMb = Math.min(25, Math.max(1, Number(field.maxSizeMb) || 5));
  const accept =
    field.allowedFileTypes === 'image'
      ? 'image/*'
      : field.allowedFileTypes === 'doc'
        ? '.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.rtf,.ppt,.pptx'
        : undefined;

  const handlePick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setErr('');
    if (!file) return;
    if (file.size > maxMb * 1024 * 1024) {
      setErr(`File is too large. Maximum allowed size is ${maxMb} MB.`);
      return;
    }
    if (!formId) {
      setErr('Form ID missing for file upload.');
      return;
    }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('fieldId', field.id);
      fd.append('file', file);
      const uploaded = await uploadFormData(`/api/public/forms/${formId}/upload`, fd, { auth: false });
      onChange({
        fileId: uploaded.fileId || '',
        url: uploaded.url,
        name: uploaded.name || file.name,
        size: uploaded.size || file.size,
        mimeType: uploaded.mimeType || file.type || '',
      });
    } catch (ex) {
      setErr(ex.message || 'Upload failed.');
    } finally {
      setBusy(false);
    }
  };

  const sizeLabel = (bytes) => {
    const kb = Number(bytes || 0) / 1024;
    return kb >= 1024 ? `${(kb / 1024).toFixed(2)} MB` : `${Math.max(1, Math.round(kb))} KB`;
  };

  return (
    <div className="file-drop-box">
      {value && typeof value === 'object' && value.url ? (
        <div className="file-uploaded-row">
          <div>
            <b>📎 {value.name || 'Uploaded file'}</b>
            <div className="muted" style={{ fontSize: 12 }}>
              {sizeLabel(value.size)} ·{' '}
              <a href={value.url} target="_blank" rel="noreferrer">
                View in Drive ↗
              </a>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <label className="btn btn-ghost btn-sm" style={{ cursor: 'pointer' }}>
              <input type="file" accept={accept} style={{ display: 'none' }} disabled={busy} onChange={handlePick} />
              Replace
            </label>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(null)}>
              Remove
            </button>
          </div>
        </div>
      ) : (
        <label className="file-pick-label" style={{ cursor: busy ? 'wait' : 'pointer' }}>
          <input type="file" accept={accept} style={{ display: 'none' }} disabled={busy} onChange={handlePick} />
          <span className="btn btn-ghost btn-sm">
            {busy ? 'Uploading to Drive…' : '📎 Choose file to upload'}
          </span>
          <span className="muted" style={{ fontSize: 12.5 }}>
            Max size: <b>{maxMb} MB</b>
            {field.allowedFileTypes === 'image'
              ? ' · Images only'
              : field.allowedFileTypes === 'doc'
                ? ' · PDF & Documents only'
                : ''}
          </span>
        </label>
      )}
      {err && <p className="q-err" style={{ marginTop: 6 }}>{err}</p>}
    </div>
  );
}

function PaymentInput({ formId, field, value, onChange }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);

  const valObj = value && typeof value === 'object' ? value : {};
  const isCustom = field.amountMode === 'custom';
  const rawAmt = isCustom ? (valObj.amount ?? '') : (field.amount ?? '');
  const numericAmt = Number(rawAmt);
  const validAmt = Number.isFinite(numericAmt) && numericAmt > 0;
  const upiId = String(field.upiId || '').trim();
  const upiUri =
    upiId && validAmt
      ? buildFormUpiUri({
          upiId,
          payeeName: field.payeeName || field.label || 'Softmax Forms',
          amount: numericAmt,
          note: field.paymentNote || field.label || 'Form Payment',
        })
      : '';

  const proofMode = field.proofMode || 'either';
  const showTxn = proofMode !== 'screenshot';
  const showShot = proofMode !== 'transaction';
  const txn = valObj.transactionId || '';
  const shot = valObj.screenshot || null;

  const updateVal = (patch) => {
    const next = {
      ...valObj,
      currency: 'INR',
      upiId,
      ...(isCustom ? {} : { amount: Number.isFinite(Number(field.amount)) ? Number(field.amount) : 0 }),
      ...patch,
    };
    onChange(next);
  };

  const handleShotPick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setErr('');
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setErr('Screenshot must be smaller than 10 MB.');
      return;
    }
    if (!formId) {
      setErr('Form ID missing for screenshot upload.');
      return;
    }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('fieldId', field.id);
      fd.append('file', file);
      const uploaded = await uploadFormData(`/api/public/forms/${formId}/upload`, fd, { auth: false });
      updateVal({
        screenshot: {
          fileId: uploaded.fileId || '',
          url: uploaded.url,
          name: uploaded.name || file.name,
          size: uploaded.size || file.size,
          mimeType: uploaded.mimeType || file.type || '',
        },
      });
    } catch (ex) {
      setErr(ex.message || 'Screenshot upload failed.');
    } finally {
      setBusy(false);
    }
  };

  const copyUpi = async () => {
    if (!upiId) return;
    try {
      await navigator.clipboard.writeText(upiId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="pay-box">
      {isCustom ? (
        <label className="field" style={{ margin: 0 }}>
          <span className="label" style={{ marginBottom: 4 }}>Enter Amount (₹ INR)</span>
          <input
            className="input"
            type="number"
            inputMode="decimal"
            min="1"
            step="any"
            placeholder="Enter amount to pay (e.g. 500)"
            value={rawAmt}
            onChange={(e) => {
              const v = e.target.value;
              updateVal({ amount: v === '' ? '' : Number(v) });
            }}
          />
        </label>
      ) : (
        <div className="pay-amount-banner">
          <span>Amount to Pay</span>
          <b>₹{validAmt ? numericAmt.toLocaleString('en-IN') : '0'}</b>
        </div>
      )}

      {!upiId ? (
        <div className="muted" style={{ fontSize: 13 }}>
          UPI ID is not configured on this question yet.
        </div>
      ) : !validAmt ? (
        <div className="muted" style={{ fontSize: 13 }}>
          Enter an amount above to generate the live UPI payment QR code.
        </div>
      ) : (
        <div className="pay-qr-row">
          <div className="pay-qr-card">
            <QrCodeSvg value={upiUri} size={184} />
          </div>
          <div className="pay-qr-meta">
            <div className="pay-meta-line">
              <span className="muted">Payee</span>
              <b>{field.payeeName || 'Softmax Forms'}</b>
            </div>
            <div className="pay-meta-line">
              <span className="muted">UPI ID</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <code className="pay-upi-code">{upiId}</code>
                <button type="button" className="btn btn-ghost btn-sm" onClick={copyUpi}>
                  {copied ? 'Copied ✓' : 'Copy'}
                </button>
              </div>
            </div>
            <div className="pay-meta-line">
              <span className="muted">Amount</span>
              <b>₹{numericAmt.toFixed(2).replace(/\.00$/, '')}</b>
            </div>
            {field.paymentNote && (
              <div className="pay-meta-line">
                <span className="muted">Note</span>
                <span>{field.paymentNote}</span>
              </div>
            )}
            <a className="btn btn-primary btn-sm" href={upiUri} style={{ justifySelf: 'start', marginTop: 4 }}>
              📱 Open UPI App to Pay
            </a>
          </div>
        </div>
      )}

      <div className="pay-proof-grid">
        {showTxn && (
          <label className="field" style={{ margin: 0 }}>
            <span className="label" style={{ marginBottom: 4 }}>
              Transaction ID / UTR {proofMode === 'transaction' || proofMode === 'both' ? '*' : ''}
            </span>
            <input
              className="input"
              maxLength={100}
              placeholder="e.g. 431234567890"
              value={txn}
              onChange={(e) => updateVal({ transactionId: e.target.value })}
            />
          </label>
        )}

        {showShot && (
          <div className="field" style={{ margin: 0 }}>
            <span className="label" style={{ marginBottom: 4 }}>
              Payment Screenshot {proofMode === 'screenshot' || proofMode === 'both' ? '*' : '(optional)'}
            </span>
            {shot && shot.url ? (
              <div className="file-uploaded-row">
                <div>
                  <b>🖼️ {shot.name || 'Screenshot'}</b>
                  <div className="muted" style={{ fontSize: 12 }}>
                    <a href={shot.url} target="_blank" rel="noreferrer">View uploaded screenshot ↗</a>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <label className="btn btn-ghost btn-sm" style={{ cursor: 'pointer' }}>
                    <input type="file" accept="image/*" style={{ display: 'none' }} disabled={busy} onChange={handleShotPick} />
                    Replace
                  </label>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => updateVal({ screenshot: null })}>
                    Remove
                  </button>
                </div>
              </div>
            ) : (
              <label className="file-pick-label" style={{ cursor: busy ? 'wait' : 'pointer' }}>
                <input type="file" accept="image/*" style={{ display: 'none' }} disabled={busy} onChange={handleShotPick} />
                <span className="btn btn-ghost btn-sm">
                  {busy ? 'Uploading screenshot…' : '📷 Upload payment screenshot'}
                </span>
              </label>
            )}
          </div>
        )}
      </div>
      {err && <p className="q-err" style={{ marginTop: 4 }}>{err}</p>}
    </div>
  );
}

// Renders ONE question for respondents (used by the public form page).
export default function FieldInput({
  formId,
  field,
  value,
  onChange,
  error,
  index = 0,
  themeStyle = 'classic',
  onEnterAdvance,
}) {
  if (field.type === 'section') {
    return (
      <div className={`section-banner section-style-${themeStyle}`} data-qid={field.id}>
        {field.imageUrl && (
          <img src={field.imageUrl} alt={field.label || 'Section header'} className="header-img-banner" />
        )}
        <div className="section-banner-body">
          <h2>{field.label || 'Section'}</h2>
          {field.description && <p className="public-desc pre-line">{field.description}</p>}
        </div>
      </div>
    );
  }

  const id = `q_${field.id}`;
  const isExam = themeStyle === 'exam';
  const isMinimal = themeStyle === 'minimal';
  const isCompact = themeStyle === 'compact';
  let control = null;

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && onEnterAdvance) {
      e.preventDefault();
      onEnterAdvance();
    }
  };

  switch (field.type) {
    case 'long':
      control = (
        <textarea
          id={id}
          className="textarea"
          rows={4}
          maxLength={5000}
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Type your detailed answer…"
        />
      );
      break;
    case 'email':
      control = (
        <input
          id={id}
          className="input"
          type="email"
          autoComplete="email"
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="name@example.com"
        />
      );
      break;
    case 'phone':
      control = (
        <input
          id={id}
          className="input"
          type="tel"
          autoComplete="tel"
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="+91 98765 43210"
        />
      );
      break;
    case 'number':
      control = (
        <input
          id={id}
          className="input"
          type="number"
          inputMode="decimal"
          step="any"
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Enter a number"
        />
      );
      break;
    case 'date':
      control = (
        <input
          id={id}
          className="input"
          type="date"
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
        />
      );
      break;
    case 'time':
      control = (
        <input
          id={id}
          className="input"
          type="time"
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
        />
      );
      break;
    case 'dropdown':
      control = (
        <select id={id} className="select" value={value || ''} onChange={(e) => onChange(e.target.value)}>
          <option value="">Choose…</option>
          {(field.options || []).map((o) => (
            <option key={o} value={o}>{o}</option>
          ))}
        </select>
      );
      break;
    case 'radio':
      control = (
        <div className="choices" role="radiogroup">
          {(field.options || []).map((o, i) => (
            <label key={o} className={`choice ${value === o ? 'on' : ''}`}>
              <input type="radio" name={id} checked={value === o} onChange={() => onChange(o)} />
              <span className="choice-mark round" />
              {isExam && <span className="choice-letter">{LETTERS[i] || i + 1}</span>}
              <span className="choice-text">{o}</span>
            </label>
          ))}
        </div>
      );
      break;
    case 'checkbox': {
      const selected = Array.isArray(value) ? value : [];
      const toggle = (o) =>
        onChange(selected.includes(o) ? selected.filter((x) => x !== o) : [...selected, o]);
      control = (
        <div className="choices">
          {(field.options || []).map((o, i) => (
            <label key={o} className={`choice ${selected.includes(o) ? 'on' : ''}`}>
              <input type="checkbox" checked={selected.includes(o)} onChange={() => toggle(o)} />
              <span className="choice-mark square" />
              {isExam && <span className="choice-letter">{LETTERS[i] || i + 1}</span>}
              <span className="choice-text">{o}</span>
            </label>
          ))}
        </div>
      );
      break;
    }
    case 'rating':
      control = (
        <div className="stars" role="radiogroup" aria-label={field.label}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              type="button"
              key={n}
              className={`star ${Number(value) >= n ? 'on' : ''}`}
              onClick={() => onChange(Number(value) === n ? '' : n)}
              aria-label={`${n} star${n > 1 ? 's' : ''}`}
            >
              ★
            </button>
          ))}
        </div>
      );
      break;
    case 'scale': {
      const sMax = field.scaleMax === 10 ? 10 : 5;
      control = (
        <div className="scale-wrap">
          <div className="scale-row" role="radiogroup" aria-label={field.label}>
            {Array.from({ length: sMax }, (_, idx) => idx + 1).map((n) => (
              <button
                type="button"
                key={n}
                className={`scale-btn ${Number(value) === n ? 'on' : ''}`}
                onClick={() => onChange(Number(value) === n ? '' : n)}
              >
                {n}
              </button>
            ))}
          </div>
          {(field.scaleMinLabel || field.scaleMaxLabel) && (
            <div className="scale-labels muted">
              <span>{field.scaleMinLabel || '1'}</span>
              <span>{field.scaleMaxLabel || String(sMax)}</span>
            </div>
          )}
        </div>
      );
      break;
    }
    case 'file':
      control = <FileUploadPicker formId={formId} field={field} value={value} onChange={onChange} />;
      break;
    case 'location':
      control = (
        <LocationPicker
          value={value}
          onChange={onChange}
          locationMode={field.locationMode || 'any'}
        />
      );
      break;
    case 'payment':
      control = <PaymentInput formId={formId} field={field} value={value} onChange={onChange} />;
      break;
    default:
      control = (
        <input
          id={id}
          className="input"
          value={value || ''}
          maxLength={500}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Your answer"
        />
      );
  }

  return (
    <div className={`q q-style-${themeStyle} ${error ? 'q-error' : ''}`} data-qid={field.id}>
      {isExam && (
        <div className="q-exam-meta">
          <span className="q-exam-num">Question {index + 1}</span>
          <span className={`q-exam-tag ${field.required ? 'req' : ''}`}>
            {field.required ? 'Required' : 'Optional'}
          </span>
        </div>
      )}
      <label className="q-title" htmlFor={id}>
        {(isMinimal || isCompact) && <span className="q-min-num">{String(index + 1).padStart(2, '0')}.</span>}
        {field.label || 'Untitled question'}
        {!isExam && field.required && <em title="Required"> *</em>}
      </label>
      {field.description && <p className="q-help">{field.description}</p>}
      {field.imageUrl && (
        <div className="q-public-img-wrap">
          <img src={field.imageUrl} alt={field.label || 'Question reference'} className="q-img-preview" />
        </div>
      )}
      {control}
      {error && <p className="q-err">{error}</p>}
    </div>
  );
}
