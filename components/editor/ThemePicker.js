'use client';
import { FORM_THEMES, THEME_COLORS } from '@/lib/shared';
import { useToast } from '../Toast';

function ThemeThumbnail({ styleKey, color }) {
  return (
    <div className={`tp-thumb tp-thumb-${styleKey}`} style={{ '--tp-brand': color }} aria-hidden="true">
      {styleKey === 'classic' && (
        <div className="tp-card">
          <div className="tp-stripe" />
          <div className="tp-line tp-title" />
          <div className="tp-line tp-sub" />
          <div className="tp-opt"><i /> <span /></div>
          <div className="tp-opt on"><i /> <span /></div>
        </div>
      )}
      {styleKey === 'exam' && (
        <div className="tp-exam tp-exam-cbt">
          <div className="tp-exam-side">
            <span className="tp-pill-dot ans">1</span>
            <span className="tp-pill-dot on">2</span>
            <span className="tp-pill-dot rev">3</span>
            <span className="tp-pill-dot">4</span>
          </div>
          <div className="tp-exam-main">
            <div className="tp-exam-q">
              <span className="tp-qtag">Q2</span>
              <div className="tp-line tp-title" />
            </div>
            <div className="tp-opt on"><i /> <span /></div>
            <div className="tp-opt"><i /> <span /></div>
          </div>
        </div>
      )}
      {styleKey === 'focused' && (
        <div className="tp-focused">
          <div className="tp-prog"><b /></div>
          <div className="tp-step-box">
            <div className="tp-line tp-sub" style={{ width: '40%' }} />
            <div className="tp-line tp-title" />
            <div className="tp-btn-mini" />
          </div>
        </div>
      )}
      {styleKey === 'minimal' && (
        <div className="tp-minimal">
          <div className="tp-line tp-title" />
          <div className="tp-min-input" />
          <div className="tp-min-input short" />
        </div>
      )}
      {styleKey === 'glass' && (
        <div className="tp-glass">
          <div className="tp-glass-card">
            <div className="tp-line tp-title" />
            <div className="tp-glass-sub" />
            <div className="tp-glass-sub" />
          </div>
        </div>
      )}
      {styleKey === 'dark' && (
        <div className="tp-dark">
          <div className="tp-dark-card">
            <div className="tp-stripe" />
            <div className="tp-line tp-title" />
            <div className="tp-opt on"><i /> <span /></div>
            <div className="tp-opt"><i /> <span /></div>
          </div>
        </div>
      )}
      {styleKey === 'split' && (
        <div className="tp-split">
          <div className="tp-split-left">
            <div className="tp-line tp-title" style={{ background: '#fff', width: '80%' }} />
            <div className="tp-line tp-sub" style={{ background: 'rgba(255,255,255,0.6)', width: '65%' }} />
          </div>
          <div className="tp-split-right">
            <div className="tp-card" style={{ padding: 5 }}>
              <div className="tp-line tp-title" style={{ width: '85%' }} />
              <div className="tp-opt on"><i /> <span /></div>
            </div>
          </div>
        </div>
      )}
      {styleKey === 'bento' && (
        <div className="tp-bento">
          <div className="tp-bento-box"><div className="tp-line tp-title" /><div className="tp-opt on"><i /> <span /></div></div>
          <div className="tp-bento-box"><div className="tp-line tp-title" /><div className="tp-opt"><i /> <span /></div></div>
        </div>
      )}
      {styleKey === 'neon' && (
        <div className="tp-neon">
          <div className="tp-neon-card">
            <div className="tp-line tp-title" style={{ background: '#f4f4f5' }} />
            <div className="tp-opt on"><i /> <span /></div>
            <div className="tp-opt"><i /> <span /></div>
          </div>
        </div>
      )}
      {styleKey === 'nature' && (
        <div className="tp-nature">
          <div className="tp-nature-card">
            <div className="tp-line tp-title" style={{ background: '#292524' }} />
            <div className="tp-opt on"><i /> <span /></div>
            <div className="tp-opt"><i /> <span /></div>
          </div>
        </div>
      )}
      {styleKey === 'compact' && (
        <div className="tp-compact">
          <div className="tp-compact-row"><span className="tp-qtag">01</span><div className="tp-line" style={{ flex: 1 }} /></div>
          <div className="tp-compact-row"><span className="tp-qtag">02</span><div className="tp-line" style={{ flex: 1 }} /></div>
        </div>
      )}
    </div>
  );
}

export default function ThemePicker({ theme, onChange, canCustomThemes = true }) {
  const toast = useToast();
  const activeStyle = theme?.style || 'classic';
  const activeColor = theme?.color || THEME_COLORS[0];

  const guardCustom = (isDefault, apply) => {
    if (!canCustomThemes && !isDefault) {
      toast('Custom themes & colors require an upgraded plan.', 'info');
      return;
    }
    apply();
  };

  return (
    <div className="tp-wrap">
      <div>
        <div className="tp-section-label">Form UI layout &amp; design</div>
        <div className="tp-grid">
          {FORM_THEMES.map((t) => {
            const active = activeStyle === t.key;
            const locked = !canCustomThemes && t.key !== 'classic';
            return (
              <button
                key={t.key}
                type="button"
                className={`tp-card-btn ${active ? 'on' : ''}`}
                style={locked ? { opacity: 0.72 } : undefined}
                onClick={() => guardCustom(t.key === 'classic', () => onChange({ style: t.key }))}
                aria-pressed={active}
              >
                <ThemeThumbnail styleKey={t.key} color={activeColor} />
                <div className="tp-meta">
                  <div className="tp-meta-head">
                    <b>{locked ? `🔒 ${t.name}` : t.name}</b>
                    <span className="tp-badge">{locked ? 'Plan' : t.badge}</span>
                  </div>
                  <small>{t.desc}</small>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="tp-color-block">
        <div className="tp-section-label">Accent colour {!canCustomThemes ? '· Custom colours require Plan upgrade' : ''}</div>
        <div className="swatches">
          {THEME_COLORS.map((c) => {
            const isDef = c.toLowerCase() === THEME_COLORS[0].toLowerCase();
            return (
              <button
                key={c}
                type="button"
                className={`swatch ${activeColor.toLowerCase() === c.toLowerCase() ? 'on' : ''}`}
                style={{ background: c, opacity: !canCustomThemes && !isDef ? 0.55 : 1 }}
                onClick={() => guardCustom(isDef, () => onChange({ color: c }))}
                aria-label={`Use colour ${c}`}
              />
            );
          })}
          <label
            className="swatch swatch-custom"
            title={canCustomThemes ? 'Custom accent colour' : 'Custom accent colour (Plan upgrade required)'}
            style={!canCustomThemes ? { opacity: 0.55 } : undefined}
          >
            <input
              type="color"
              value={activeColor}
              onChange={(e) => guardCustom(false, () => onChange({ color: e.target.value }))}
              aria-label="Custom colour"
            />
            <span style={{ background: activeColor }}>{canCustomThemes ? '+' : '🔒'}</span>
          </label>
        </div>
      </div>
    </div>
  );
}
