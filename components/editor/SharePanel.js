'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '../AuthProvider';
import { useToast } from '../Toast';

function CopyBox({ label, value, rows = 3, onCopy }) {
  return (
    <div className="copybox">
      <div className="copybox-head">
        <b>{label}</b>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => onCopy(value)}>Copy</button>
      </div>
      <textarea className="code-area" readOnly rows={rows} value={value} onFocus={(e) => e.target.select()} />
    </div>
  );
}

export default function SharePanel({ form }) {
  const { profile, activePlan } = useAuth();
  const canEmbed = !!(profile?.isAdmin || activePlan?.features?.canEmbedWebsite);
  const toast = useToast();
  const [origin, setOrigin] = useState('');
  const [height, setHeight] = useState(700);

  useEffect(() => setOrigin(window.location.origin), []);

  const link = `${origin}/f/${form.id}`;
  const embedUrl = `${link}?embed=1`;
  const title = (form.title || 'Form').replace(/"/g, '&quot;');

  const iframe = `<iframe src="${embedUrl}" width="100%" height="${height}" style="border:0;max-width:100%" loading="lazy" title="${title}"></iframe>`;

  const autoHeight = `<iframe id="softmax-${form.id}" src="${embedUrl}" width="100%" height="${height}" style="border:0;max-width:100%" loading="lazy" title="${title}"></iframe>
<script>
  window.addEventListener('message', function (e) {
    var d = e.data;
    if (d && d.type === 'softmax-forms:height' && d.id === '${form.id}') {
      document.getElementById('softmax-${form.id}').style.height = d.height + 'px';
    }
  });
</script>`;

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      toast('Copied to clipboard ✓', 'success');
    } catch {
      toast('Could not copy automatically. Select the text and copy it.', 'error');
    }
  }

  async function shareAnywhere() {
    const text = `Please fill out "${form.title || 'this form'}": ${link}`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title: form.title || 'Softmax Form', text, url: link });
        return;
      } catch {
        /* fallback to copy */
      }
    }
    copy(text);
  }

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(`Please fill out "${form.title || 'this form'}": ${link}`)}`;

  return (
    <div className="editor-col">
      <section className="panel">
        <h3>🔗 Share link</h3>
        <p className="muted">Anyone with this link can open your form{form.settings.requireSignin ? ' (after signing in)' : ''}.</p>
        <div className="link-row">
          <input className="input" readOnly value={link} onFocus={(e) => e.target.select()} />
          <button className="btn btn-primary" onClick={() => copy(link)}>Copy link</button>
          <a className="btn btn-ghost" href={whatsappUrl} target="_blank" rel="noreferrer">WhatsApp</a>
          <button type="button" className="btn btn-ghost" onClick={shareAnywhere}>Share</button>
          <a className="btn btn-ghost" href={link} target="_blank" rel="noreferrer">Open ↗</a>
        </div>
      </section>

      <section className="panel">
        <h3>🌐 Embed on your website</h3>
        {!canEmbed ? (
          <div className="banner banner-warn" style={{ marginTop: 10 }}>
            <div className="banner-icon">🔒</div>
            <div className="banner-text">
              <b>Website embed code requires a plan upgrade</b>
              <span>Upgrade your plan or enable Website Embed in Admin Console to embed forms via iframe.</span>
            </div>
            <Link href="/plans" className="btn btn-primary btn-sm">View Plans</Link>
          </div>
        ) : (
          <>
            <p className="muted">Paste this iframe code into any website, blog or page builder.</p>

            <label className="field inline">
          <span className="label">Height (px)</span>
          <input
            className="input input-sm"
            type="number"
            min={200}
            max={3000}
            step={50}
            value={height}
            onChange={(e) => setHeight(Math.max(200, Math.min(3000, Number(e.target.value) || 700)))}
          />
        </label>

        <CopyBox label="Basic iframe" value={iframe} rows={3} onCopy={copy} />
        <CopyBox label="iframe with automatic height (recommended)" value={autoHeight} rows={9} onCopy={copy} />

        {form.settings.requireSignin && (
          <p className="hint">
            ⚠️ This form requires sign-in. Email/password sign-in works inside an iframe; the Google popup may be
            blocked by some browsers, so a “open in new tab” fallback is shown to visitors.
          </p>
        )}
          </>
        )}
      </section>

      <section className="panel">
        <h3>👀 Live preview</h3>
        {origin && (
          <div className="preview-frame">
            <iframe src={embedUrl} title="Form preview" style={{ width: '100%', height, border: 0 }} />
          </div>
        )}
      </section>
    </div>
  );
}
