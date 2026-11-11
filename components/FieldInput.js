'use client';

// Renders ONE question for respondents (used by the public form page).
export default function FieldInput({ field, value, onChange, error }) {
  const id = `q_${field.id}`;
  let control = null;

  switch (field.type) {
    case 'long':
      control = (
        <textarea id={id} className="textarea" rows={4} maxLength={5000} value={value || ''} onChange={(e) => onChange(e.target.value)} />
      );
      break;
    case 'email':
      control = (
        <input id={id} className="input" type="email" autoComplete="email" value={value || ''} onChange={(e) => onChange(e.target.value)} placeholder="name@example.com" />
      );
      break;
    case 'number':
      control = (
        <input id={id} className="input" type="number" inputMode="decimal" step="any" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
      );
      break;
    case 'date':
      control = (
        <input id={id} className="input" type="date" value={value || ''} onChange={(e) => onChange(e.target.value)} />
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
          {(field.options || []).map((o) => (
            <label key={o} className={`choice ${value === o ? 'on' : ''}`}>
              <input type="radio" name={id} checked={value === o} onChange={() => onChange(o)} />
              <span className="choice-mark round" />
              <span>{o}</span>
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
          {(field.options || []).map((o) => (
            <label key={o} className={`choice ${selected.includes(o) ? 'on' : ''}`}>
              <input type="checkbox" checked={selected.includes(o)} onChange={() => toggle(o)} />
              <span className="choice-mark square" />
              <span>{o}</span>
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
    default:
      control = (
        <input id={id} className="input" value={value || ''} maxLength={500} onChange={(e) => onChange(e.target.value)} />
      );
  }

  return (
    <div className={`q ${error ? 'q-error' : ''}`} data-qid={field.id}>
      <label className="q-title" htmlFor={id}>
        {field.label || 'Untitled question'}
        {field.required && <em title="Required"> *</em>}
      </label>
      {field.description && <p className="q-help">{field.description}</p>}
      {control}
      {error && <p className="q-err">{error}</p>}
    </div>
  );
}
