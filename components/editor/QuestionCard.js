'use client';
import { FIELD_TYPES, OPTION_TYPES } from '@/lib/shared';
import Toggle from '../Toggle';

const PREVIEWS = {
  short: 'Short answer text',
  email: 'name@example.com',
  number: '123',
  date: 'dd / mm / yyyy',
  long: 'Long answer text',
};

export default function QuestionCard({ field, index, total, onChange, onTypeChange, onDelete, onDuplicate, onMove }) {
  const hasOptions = OPTION_TYPES.includes(field.type);
  const options = field.options || [];

  const setOption = (i, value) => onChange({ options: options.map((o, j) => (j === i ? value : o)) });
  const addOption = () => onChange({ options: [...options, `Option ${options.length + 1}`] });
  const removeOption = (i) => options.length > 1 && onChange({ options: options.filter((_, j) => j !== i) });

  return (
    <div className="q-card">
      <div className="q-head">
        <span className="q-num">{index + 1}</span>
        <input
          className="q-label"
          value={field.label}
          placeholder="Type your question"
          onChange={(e) => onChange({ label: e.target.value })}
        />
        <select className="select q-type" value={field.type} onChange={(e) => onTypeChange(e.target.value)} aria-label="Question type">
          {FIELD_TYPES.map((t) => (
            <option key={t.type} value={t.type}>{t.label}</option>
          ))}
        </select>
      </div>

      <input
        className="q-desc"
        value={field.description || ''}
        placeholder="Help text (optional)"
        onChange={(e) => onChange({ description: e.target.value })}
      />

      {hasOptions ? (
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
      ) : (
        <div className={`q-preview ${field.type === 'long' ? 'tall' : ''}`}>{PREVIEWS[field.type] || PREVIEWS.short}</div>
      )}

      <div className="q-foot">
        <label className="switch-row">
          <Toggle checked={field.required} onChange={(v) => onChange({ required: v })} label="Required" />
          <span>Required</span>
        </label>
        <div className="q-actions">
          <button type="button" className="icon-btn" title="Move up" onClick={() => onMove(-1)} disabled={index === 0}>↑</button>
          <button type="button" className="icon-btn" title="Move down" onClick={() => onMove(1)} disabled={index === total - 1}>↓</button>
          <button type="button" className="icon-btn" title="Duplicate" onClick={onDuplicate}>⧉</button>
          <button type="button" className="icon-btn danger" title="Delete question" onClick={onDelete} disabled={total <= 1}>🗑</button>
        </div>
      </div>
    </div>
  );
}
