import Link from 'next/link';
import Navbar from '@/components/Navbar';
import Logo from '@/components/Logo';

const FEATURES = [
  { icon: '🧩', title: 'Simple form builder', text: 'Short answers, paragraphs, choices, dropdowns, dates, ratings. Add, reorder and duplicate questions in a click.' },
  { icon: '📗', title: 'Live Google Sheets sync', text: 'Every submission becomes a new row in a Google Sheet inside your own Drive. Download it as Excel any time.' },
  { icon: '🔐', title: 'Sign-in on or off', text: 'Decide per form: anyone can answer, or respondents must sign in first and their email is saved with the answer.' },
  { icon: '🛡️', title: 'Captcha protection', text: 'Turn captcha on to block spam bots. Honeypot protection is always active in the background.' },
  { icon: '🌐', title: 'Embed anywhere', text: 'Copy one iframe snippet and drop your form into any website, blog or landing page. Auto-height included.' },
  { icon: '🗂️', title: 'Your data, your Drive', text: 'Only you can open your sheets. Responses are also backed up safely in your account.' },
];

const STEPS = [
  { n: '1', title: 'Create your account', text: 'Sign up with Google or email in seconds.' },
  { n: '2', title: 'Connect Google Drive', text: 'One click. We create the sheet for every new form automatically.' },
  { n: '3', title: 'Build, share, collect', text: 'Share the link or embed the form. Responses appear in your sheet instantly.' },
];

export default function Home() {
  return (
    <>
      <Navbar variant="site" />

      <section className="hero">
        <div className="hero-blob hero-blob-1" />
        <div className="hero-blob hero-blob-2" />
        <div className="container hero-grid">
          <div className="hero-copy">
            <span className="pill">✨ Forms + Google Sheets, finally together</span>
            <h1>
              Build forms that fill your <span className="grad">Google Sheet</span> by themselves.
            </h1>
            <p className="lead">
              Softmax Forms lets you create surveys and forms, collect every response in your own Google Drive,
              control sign-in and captcha, and embed the form on any website.
            </p>
            <div className="hero-cta">
              <Link href="/signup" className="btn btn-primary btn-lg">Start for free →</Link>
              <a href="#how" className="btn btn-ghost btn-lg">See how it works</a>
            </div>
            <p className="hero-note">No credit card · Works with any Google account</p>
          </div>

          <div className="hero-visual" aria-hidden="true">
            <div className="mock mock-form">
              <div className="mock-bar"><i /><i /><i /></div>
              <div className="mock-title">Event RSVP</div>
              <div className="mock-label">Your name</div>
              <div className="mock-input">Aarav Sharma</div>
              <div className="mock-label">Will you attend?</div>
              <div className="mock-radio on"><span /> Yes, count me in</div>
              <div className="mock-radio"><span /> Maybe</div>
              <div className="mock-label">Rate the venue</div>
              <div className="mock-stars">★★★★<em>★</em></div>
              <div className="mock-btn">Submit</div>
            </div>

            <div className="mock mock-sheet">
              <div className="mock-sheet-head">
                <span className="sheet-dot" /> Event RSVP (Softmax Forms)
              </div>
              <table>
                <thead><tr><th>Name</th><th>Attending</th><th>Rating</th></tr></thead>
                <tbody>
                  <tr><td>Aarav Sharma</td><td>Yes</td><td>5</td></tr>
                  <tr><td>Diya Verma</td><td>Maybe</td><td>4</td></tr>
                  <tr><td>Kabir Singh</td><td>Yes</td><td>5</td></tr>
                  <tr className="new"><td>Meera Iyer</td><td>Yes</td><td>4</td></tr>
                </tbody>
              </table>
            </div>
            <div className="mock-arrow">➜</div>
          </div>
        </div>
      </section>

      <section id="features" className="section">
        <div className="container">
          <div className="section-head">
            <span className="eyebrow">Features</span>
            <h2>Everything you need to collect answers</h2>
            <p className="muted">Powerful where it matters, simple everywhere else.</p>
          </div>
          <div className="feature-grid">
            {FEATURES.map((f) => (
              <div key={f.title} className="feature">
                <div className="feature-icon">{f.icon}</div>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="how" className="section section-alt">
        <div className="container">
          <div className="section-head">
            <span className="eyebrow">How it works</span>
            <h2>From idea to responses in three steps</h2>
          </div>
          <div className="steps">
            {STEPS.map((s) => (
              <div key={s.n} className="step">
                <div className="step-n">{s.n}</div>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="embed" className="section">
        <div className="container embed-demo">
          <div>
            <span className="eyebrow">Embed</span>
            <h2>Put your form on any website</h2>
            <p className="muted">
              Every form gets a public link and a ready-made iframe snippet. Paste it into WordPress, Webflow,
              Wix, Notion or plain HTML — the form resizes itself automatically.
            </p>
            <Link href="/signup" className="btn btn-primary">Create your first form</Link>
          </div>
          <pre className="code-sample">{`<iframe
  src="https://your-site.com/f/FORM_ID?embed=1"
  width="100%" height="640"
  style="border:0;max-width:100%"
  title="My form"
></iframe>`}</pre>
        </div>
      </section>

      <section className="cta">
        <div className="container cta-inner">
          <h2>Ready to stop copy-pasting responses?</h2>
          <p>Create your free Softmax Forms account and build your first form in under two minutes.</p>
          <Link href="/signup" className="btn btn-white btn-lg">Get started free</Link>
        </div>
      </section>

      <footer className="footer">
        <div className="container footer-inner">
          <Logo size={26} />
          <span className="muted">© {new Date().getFullYear()} Softmax Forms. All rights reserved.</span>
        </div>
      </footer>
    </>
  );
}
