'use client';
import { useState } from 'react';
import {
  FIELD_TYPES,
  FILE_SIZE_PRESETS_MB,
  FILE_TYPE_PRESETS,
  OPTION_TYPES,
} from '@/lib/shared';
import Toggle from '../Toggle';

const PREVIEWS = {
  short: 'Short answer text',
  email: 'name@example.com',
  phone: '+91 98765 43210',
  number: '123',
  date: 'dd / mm / yyyy',
  time: '09:30 AM',
  long: 'Long answer text',
  location: '📍 Current location or pick on interactive map',
};

export default function QuestionCard({
  field,
  index,
  total,
  canLocationField = true,
  canPaymentField = true,
  canFileField = true,
  onUploadImage,
  onChange,
  onTypeChange,
  onDelete,
  onDuplicate,
  onMove,
}) {
  const [imgBusy, setImgBusy] = useState(false);
  const isSection = field.type === 'section';
  const hasOptions = OPTION_TYPES.includes(field.type);
  const options = field.options || [];

  const setOption = (i, value) => onChange({ options: options.map((o, j) => (j === i ? value : o)) });
  const addOption = () => onChange({ options: [...options, `Option ${options.length + 1}`] });
  const removeOption = (i) => options.length > 1 && onChange({ options: options.filter((_, j) => j !== i) });

  async function pickImage(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUploadImage) return;
    setImgBusy(true);
    try {
      const uploaded = await onUploadImage(file);
      if (uploaded?.imageUrl) {
        onChange({ imageUrl: uploaded.imageUrl, imageDriveId: uploaded.fileId || '' });
      }
    } finally {
      setImgBusy(false);
    }
  }

  return (
    <div className={`q-card ${isSection ? 'q-card-section' : ''}`}>
      <div className="q-head">
        <span className="q-num">{isSection ? '§' : index + 1}</span>
        <input
          className="q-label"
          value={field.label}
          placeholder={isSection ? 'Section header title' : 'Type your question'}
          onChange={(e) => onChange({ label: e.target.value })}
        />
        <select className="select q-type" value={field.type} onChange={(e) => onTypeChange(e.target.value)} aria-label="Question type">
          {FIELD_TYPES.map((t) => {
            const locked =
              (t.type === 'location' && !canLocationField) ||
              (t.type === 'payment' && !canPaymentField) ||
              (t.type === 'file' && !canFileField);
            return (
              <option key={t.type} value={t.type}>
                {locked ? `${t.label} (🔒 Plan)` : t.label}
              </option>
            );
          })}
        </select>
      </div>

      <input
        className="q-desc"
        value={field.description || ''}
        placeholder={isSection ? 'Section description or instructions (optional)' : 'Help text (optional)'}
        onChange={(e) => onChange({ description: e.target.value })}
      />

      {field.imageUrl && (
        <div className="q-img-wrap">
          <img src={field.imageUrl} alt={field.label || 'Question image'} className="q-img-preview" />
          <div className="q-img-bar">
            <span className="muted" style={{ fontSize: 12 }}>Saved to Local Drive</span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onChange({ imageUrl: '', imageDriveId: '' })}
            >
              Remove image
            </button>
          </div>
        </div>
      )}

      {isSection ? (
        <div className="q-preview" style={{ borderStyle: 'solid', fontWeight: 600 }}>
          📑 Respondents see this as a Section Header banner{onUploadImage ? ' — attach a header image below if needed' : ''}.
        </div>
      ) : hasOptions ? (
        <div className="options">
          {options.map((o, i) => (
            <div className="option-row" key={i}>
              <span className={`opt-mark ${field.type === 'checkbox' ? 'square' : field.type === 'radio' ? 'round' : 'num'}`}>
                {field.type === 'dropdown' ? i + 1 : ''}
              </span>
              <input className="input input-sm" value={o} onChange={(e) => setOption(i, e.target.value)} placeholder={`Option ${i + 1}`} />
              <button type="button" className="icon-btn" onClick={() => removeOption(i)} disabled={options.length <= 1} aria-label="Remove option">✕</button>
            </div>
          ))}
          <button type="button" className="link-btn add-opt" onClick={addOption}>+ Add option</button>
        </div>
      ) : field.type === 'rating' ? (
        <div className="q-preview stars-preview">★ ★ ★ ★ ★</div>
      ) : field.type === 'scale' ? (
        <div className="scale-cfg">
          <div className="scale-cfg-row">
            <label className="field inline" style={{ margin: 0 }}>
              <span className="label" style={{ margin: 0 }}>Max scale</span>
              <select
                className="select input-sm"
                value={field.scaleMax === 10 ? 10 : 5}
                onChange={(e) => onChange({ scaleMax: Number(e.target.value) })}
              >
                <option value={5}>1 to 5</option>
                <option value={10}>1 to 10</option>
              </select>
            </label>
            <input
              className="input input-sm"
              style={{ maxWidth: 130 }}
              value={field.scaleMinLabel ?? ''}
              placeholder="Min label (e.g. Low)"
              onChange={(e) => onChange({ scaleMinLabel: e.target.value })}
            />
            <input
              className="input input-sm"
              style={{ maxWidth: 130 }}
              value={field.scaleMaxLabel ?? ''}
              placeholder="Max label (e.g. High)"
              onChange={(e) => onChange({ scaleMaxLabel: e.target.value })}
            />
          </div>
          <div className="q-preview" style={{ marginTop: 8 }}>
            {Array.from({ length: field.scaleMax === 10 ? 10 : 5 }, (_, k) => k + 1).join('  ·  ')}
          </div>
        </div>
      ) : field.type === 'file' ? (
        <div className="scale-cfg">
          <div className="scale-cfg-row">
            <label className="field inline" style={{ margin: 0 }}>
              <span className="label" style={{ margin: 0 }}>Max file size</span>
              <select
                className="select input-sm"
                value={field.maxSizeMb || 5}
                onChange={(e) => onChange({ maxSizeMb: Number(e.target.value) })}
              >
                {FILE_SIZE_PRESETS_MB.map((mb) => (
                  <option key={mb} value={mb}>{mb} MB</option>
                ))}
              </select>
            </label>
            <label className="field inline" style={{ margin: 0 }}>
              <span className="label" style={{ margin: 0 }}>File types</span>
              <select
                className="select input-sm"
                value={field.allowedFileTypes || 'all'}
                onChange={(e) => onChange({ allowedFileTypes: e.target.value })}
              >
                {FILE_TYPE_PRESETS.map((p) => (
                  <option key={p.value} value={p.value}>{p.label}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="q-preview" style={{ marginTop: 8 }}>
            📎 Upload saved to Local Drive (Max {field.maxSizeMb || 5} MB · link stored in answers)
          </div>
        </div>
      ) : field.type === 'location' ? (
        <div className="scale-cfg">
          <div className="scale-cfg-row">
            <label className="field inline" style={{ margin: 0 }}>
              <span className="label" style={{ margin: 0 }}>Location Mode</span>
              <select
                className="select input-sm"
                value={field.locationMode === 'current_only' ? 'current_only' : 'any'}
                onChange={(e) => onChange({ locationMode: e.target.value })}
              >
                <option value="any">Current location or pick on map (Any location)</option>
                <option value="current_only">Current location only (Disable map selection)</option>
              </select>
            </label>
          </div>
          <div className="q-preview" style={{ marginTop: 8 }}>
            {field.locationMode === 'current_only'
              ? '📍 Respondents can only capture their current GPS location (map click is disabled)'
              : '📍 Respondents can use current location or tap anywhere on the map'}
          </div>
        </div>
      ) : field.type === 'payment' ? (
        <div className="scale-cfg" style={{ display: 'grid', gap: 10 }}>
          <div className="scale-cfg-row">
            <label className="field" style={{ margin: 0, flex: '1 1 200px' }}>
              <span className="label" style={{ marginBottom: 4 }}>UPI ID (Receiver) *</span>
              <input
                className="input input-sm"
                value={field.upiId ?? ''}
                placeholder="e.g. yourname@okicici"
                onChange={(e) => onChange({ upiId: e.target.value })}
              />
            </label>
            <label className="field" style={{ margin: 0, flex: '1 1 180px' }}>
              <span className="label" style={{ marginBottom: 4 }}>Payee / Business Name</span>
              <input
                className="input input-sm"
                value={field.payeeName ?? ''}
                placeholder="e.g. Softmax Academy"
                onChange={(e) => onChange({ payeeName: e.target.value })}
              />
            </label>
          </div>
          <div className="scale-cfg-row">
            <label className="field" style={{ margin: 0, flex: '1 1 180px' }}>
              <span className="label" style={{ marginBottom: 4 }}>Amount Mode</span>
              <select
                className="select input-sm"
                value={field.amountMode === 'custom' ? 'custom' : 'fixed'}
                onChange={(e) => onChange({ amountMode: e.target.value })}
              >
                <option value="fixed">Fixed amount (set here)</option>
                <option value="custom">User enters amount at runtime</option>
              </select>
            </label>
            {field.amountMode !== 'custom' && (
              <label className="field" style={{ margin: 0, width: 140 }}>
                <span className="label" style={{ marginBottom: 4 }}>Amount (₹)</span>
                <input
                  className="input input-sm"
                  type="number"
                  min="1"
                  step="any"
                  value={field.amount ?? 100}
                  onChange={(e) => onChange({ amount: e.target.value === '' ? '' : Number(e.target.value) })}
                />
              </label>
            )}
            <label className="field" style={{ margin: 0, flex: '1 1 190px' }}>
              <span className="label" style={{ marginBottom: 4 }}>Payment Proof Required</span>
              <select
                className="select input-sm"
                value={field.proofMode || 'either'}
                onChange={(e) => onChange({ proofMode: e.target.value })}
              >
                <option value="either">Transaction ID or Screenshot</option>
                <option value="transaction">Transaction ID / UTR only</option>
                <option value="screenshot">Screenshot upload only</option>
                <option value="both">Both Transaction ID &amp; Screenshot</option>
              </select>
            </label>
          </div>
          <label className="field" style={{ margin: 0 }}>
            <span className="label" style={{ marginBottom: 4 }}>Payment Note (optional)</span>
            <input
              className="input input-sm"
              value={field.paymentNote ?? ''}
              placeholder="e.g. Registration fee"
              onChange={(e) => onChange({ paymentNote: e.target.value })}
            />
          </label>
          <div className="q-preview" style={{ marginTop: 2 }}>
            💳 Generates live UPI QR at runtime
            {field.upiId ? ` for ${field.upiId}` : ' (enter UPI ID above)'}
            {field.amountMode === 'custom' ? ' · Amount entered by respondent' : ` · ₹${field.amount || 100}`}
          </div>
        </div>
      ) : (
        <div className={`q-preview ${field.type === 'long' ? 'tall' : ''}`}>{PREVIEWS[field.type] || PREVIEWS.short}</div>
      )}

      <div className="q-foot">
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
          {!isSection && (
            <label className="switch-row">
              <Toggle checked={field.required} onChange={(v) => onChange({ required: v })} label="Required" />
              <span>Required</span>
            </label>
          )}
          {onUploadImage && (
            <label className="btn btn-ghost btn-sm" style={{ cursor: imgBusy ? 'wait' : 'pointer' }}>
              <input
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                disabled={imgBusy}
                onChange={pickImage}
              />
              {imgBusy ? 'Uploading…' : field.imageUrl ? '🖼️ Change image' : '🖼️ Add image'}
            </label>
          )}
        </div>
        <div className="q-actions">
          <button type="button" className="icon-btn" title="Move up" onClick={() => onMove(-1)} disabled={index === 0}>↑</button>
          <button type="button" className="icon-btn" title="Move down" onClick={() => onMove(1)} disabled={index === total - 1}>↓</button>
          <button type="button" className="icon-btn" title="Duplicate" onClick={onDuplicate}>⧉</button>
          <button type="button" className="icon-btn danger" title="Delete" onClick={onDelete} disabled={total <= 1}>🗑</button>
        </div>
      </div>
    </div>
  );
}
