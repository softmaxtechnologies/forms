'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import Logo from '@/components/Logo';

const FEATURES = [
  {
    icon: '✨',
    title: 'Build with AI',
    text: 'Describe the form you want in plain words. Our AI turns it into a ready-to-use form in seconds.',
  },
  {
    icon: '🧩',
    title: 'Simple form builder',
    text: 'Short answers, paragraphs, choices, dropdowns, dates, ratings. Add, reorder and duplicate questions in a click.',
  },
  {
    icon: '📊',
    title: 'Smart responses',
    text: 'Responses are organized, easy to filter, and exportable. Download as CSV or Excel anytime.',
  },
  {
    icon: '🔐',
    title: 'Sign-in on or off',
    text: 'Decide per form: anyone can answer, or respondents must sign in first and their email is saved with the response.',
  },
  {
    icon: '🛡️',
    title: 'Captcha protection',
    text: 'Turn captcha on to block spam bots. Honeypot protection is always active in the background.',
  },
  {
    icon: '🌐',
    title: 'Embed anywhere',
    text: 'Copy one iframe snippet and drop your form into any website, blog or landing page. Auto-height included.',
  },
];

const STEPS = [
  { n: '1', title: 'Say what you need', text: 'Type one sentence: “a feedback form with rating and comments.” That’s it.' },
  { n: '2', title: 'Watch AI build it', text: 'Your form appears fully built in seconds. Tweak anything you like in the editor.' },
  { n: '3', title: 'Share and collect', text: 'Send the link or embed it anywhere. Responses start flowing in instantly.' },
];

function AnimatedBackground() {
  const wrapRef = useRef(null);
  const blob1Ref = useRef(null);
  const blob2Ref = useRef(null);
  const blob3Ref = useRef(null);
  const [ripples, setRipples] = useState([]);
  const target = useRef({ x: 0, y: 0 });
  const pos = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return undefined;

    const handleMove = (e) => {
      target.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      target.current.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    const handleLeave = () => {
      target.current.x = 0;
      target.current.y = 0;
    };
    const handleClick = (e) => {
      const id = Math.random().toString(36).slice(2);
      setRipples((list) => [...list, { id, x: e.clientX, y: e.clientY }]);
      setTimeout(() => {
        setRipples((list) => list.filter((r) => r.id !== id));
      }, 950);
    };

    let raf;
    const tick = () => {
      pos.current.x += (target.current.x - pos.current.x) * 0.05;
      pos.current.y += (target.current.y - pos.current.y) * 0.05;
      const x = pos.current.x;
      const y = pos.current.y;

      if (blob1Ref.current) blob1Ref.current.style.transform = `translate3d(${x * 60}px, ${y * 45}px, 0)`;
      if (blob2Ref.current) blob2Ref.current.style.transform = `translate3d(${x * -70}px, ${y * -55}px, 0)`;
      if (blob3Ref.current) blob3Ref.current.style.transform = `translate3d(${x * 40}px, ${y * -60}px, 0)`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseleave', handleLeave);
    window.addEventListener('click', handleClick);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseleave', handleLeave);
      window.removeEventListener('click', handleClick);
    };
  }, []);

  return (
    <div ref={wrapRef} className="page-bg" aria-hidden="true">
      <div ref={blob1Ref} className="page-blob page-blob-1" />
      <div ref={blob2Ref} className="page-blob page-blob-2" />
      <div ref={blob3Ref} className="page-blob page-blob-3" />

      <div className="page-grid" />

      <div className="page-particles">
        {Array.from({ length: 18 }).map((_, i) => (
          <span key={i} className={`page-particle page-particle-${(i % 6) + 1}`} />
        ))}
      </div>

      {ripples.map((r) => (
        <span key={r.id} className="page-ripple" style={{ left: r.x, top: r.y }} />
      ))}
    </div>
  );
}

export default function Home() {
  return (
    <>
      <AnimatedBackground />
      <Navbar variant="site" />

      <main className="home-wrap">
        {/* ============================= HERO ============================= */}
        <section className="hero">
          <div className="container hero-grid">
            <div className="hero-copy">
              <span className="pill">✨ AI-powered form builder</span>
              <h1>
                Describe the form.<br />
                <span className="grad">AI does the rest.</span>
              </h1>
              <p className="lead">
                Type what you need — a survey, an RSVP, a feedback form — and AI builds a polished form
                for you in seconds. Share it or embed it anywhere, then watch the responses roll in.
              </p>
              <div className="hero-cta">
                <Link href="/signup" className="btn btn-primary btn-lg">
                  Start for free →
                </Link>
                <a href="#how" className="btn btn-ghost btn-lg">
                  See how it works
                </a>
              </div>
              <p className="hero-note">No credit card · No setup · Works with any account</p>
            </div>

            <div className="hero-visual">
              <div className="mock mock-form mock-float">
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

              <div className="mock mock-sheet mock-float-slow">
                <div className="mock-sheet-head">
                  <span className="sheet-dot" /> Event RSVP · responses
                </div>
                <table>
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Attending</th>
                      <th>Rating</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr><td>Aarav Sharma</td><td>Yes</td><td>5</td></tr>
                    <tr><td>Diya Verma</td><td>Maybe</td><td>4</td></tr>
                    <tr><td>Kabir Singh</td><td>Yes</td><td>5</td></tr>
                    <tr className="new"><td>Meera Iyer</td><td>Yes</td><td>4</td></tr>
                  </tbody>
                </table>
              </div>
              <div className="mock-arrow mock-arrow-new">➜</div>
            </div>
          </div>
        </section>

        {/* ============================= FEATURES ============================= */}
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

        {/* ============================= HOW ============================= */}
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

        {/* ============================= EMBED ============================= */}
        <section id="embed" className="section">
          <div className="container embed-demo">
            <div>
              <span className="eyebrow">Embed</span>
              <h2>Put your form on any website</h2>
              <p className="muted">
                Every form gets a public link and a ready-made iframe snippet. Paste it into WordPress,
                Webflow, Wix, Notion or plain HTML — the form resizes itself automatically.
              </p>
              <Link href="/signup" className="btn btn-primary">
                Create your first form
              </Link>
            </div>
            <pre className="code-sample">{`<iframe
  src="https://your-site.com/f/FORM_ID?embed=1"
  width="100%" height="640"
  style="border:0;max-width:100%"
  title="My form"
></iframe>`}</pre>
          </div>
        </section>

        {/* ============================= CTA ============================= */}
        <section className="cta">
          <div className="container cta-inner">
            <h2>Ready to stop copy-pasting responses?</h2>
            <p>Create your free Softmax Forms account and build your first form in under two minutes.</p>
            <Link href="/signup" className="btn btn-white btn-lg">
              Get started free
            </Link>
          </div>
        </section>

        <footer className="footer">
          <div className="container footer-inner">
            <Logo size={26} />
            <span className="muted">© {new Date().getFullYear()} Softmax Forms. All rights reserved.</span>
          </div>
        </footer>
      </main>
    </>
  );
}












// import Link from 'next/link';
// import Navbar from '@/components/Navbar';
// import Logo from '@/components/Logo';

// const FEATURES = [
//   { icon: '🧩', title: 'Simple form builder', text: 'Short answers, paragraphs, choices, dropdowns, dates, ratings. Add, reorder and duplicate questions in a click.' },
//   { icon: '📗', title: 'Live Google Sheets sync', text: 'Every submission becomes a new row in a Google Sheet inside your own Drive. Download it as Excel any time.' },
//   { icon: '🔐', title: 'Sign-in on or off', text: 'Decide per form: anyone can answer, or respondents must sign in first and their email is saved with the answer.' },
//   { icon: '🛡️', title: 'Captcha protection', text: 'Turn captcha on to block spam bots. Honeypot protection is always active in the background.' },
//   { icon: '🌐', title: 'Embed anywhere', text: 'Copy one iframe snippet and drop your form into any website, blog or landing page. Auto-height included.' },
//   { icon: '🗂️', title: 'Your data, your Drive', text: 'Only you can open your sheets. Responses are also backed up safely in your account.' },
// ];

// const STEPS = [
//   { n: '1', title: 'Create your account', text: 'Sign up with Google or email in seconds.' },
//   { n: '2', title: 'Connect Google Drive', text: 'One click. We create the sheet for every new form automatically.' },
//   { n: '3', title: 'Build, share, collect', text: 'Share the link or embed the form. Responses appear in your sheet instantly.' },
// ];

// export default function Home() {
//   return (
//     <>
//       <Navbar variant="site" />

//       <section className="hero">
//         <div className="hero-blob hero-blob-1" />
//         <div className="hero-blob hero-blob-2" />
//         <div className="container hero-grid">
//           <div className="hero-copy">
//             <span className="pill">✨ Forms + Google Sheets, finally together</span>
//             <h1>
//               Build forms that fill your <span className="grad">Google Sheet</span> by themselves.
//             </h1>
//             <p className="lead">
//               Softmax Forms lets you create surveys and forms, collect every response in your own Google Drive,
//               control sign-in and captcha, and embed the form on any website.
//             </p>
//             <div className="hero-cta">
//               <Link href="/signup" className="btn btn-primary btn-lg">Start for free →</Link>
//               <a href="#how" className="btn btn-ghost btn-lg">See how it works</a>
//             </div>
//             <p className="hero-note">No credit card · Works with any Google account</p>
//           </div>

//           <div className="hero-visual" aria-hidden="true">
//             <div className="mock mock-form">
//               <div className="mock-bar"><i /><i /><i /></div>
//               <div className="mock-title">Event RSVP</div>
//               <div className="mock-label">Your name</div>
//               <div className="mock-input">Aarav Sharma</div>
//               <div className="mock-label">Will you attend?</div>
//               <div className="mock-radio on"><span /> Yes, count me in</div>
//               <div className="mock-radio"><span /> Maybe</div>
//               <div className="mock-label">Rate the venue</div>
//               <div className="mock-stars">★★★★<em>★</em></div>
//               <div className="mock-btn">Submit</div>
//             </div>

//             <div className="mock mock-sheet">
//               <div className="mock-sheet-head">
//                 <span className="sheet-dot" /> Event RSVP (Softmax Forms)
//               </div>
//               <table>
//                 <thead><tr><th>Name</th><th>Attending</th><th>Rating</th></tr></thead>
//                 <tbody>
//                   <tr><td>Aarav Sharma</td><td>Yes</td><td>5</td></tr>
//                   <tr><td>Diya Verma</td><td>Maybe</td><td>4</td></tr>
//                   <tr><td>Kabir Singh</td><td>Yes</td><td>5</td></tr>
//                   <tr className="new"><td>Meera Iyer</td><td>Yes</td><td>4</td></tr>
//                 </tbody>
//               </table>
//             </div>
//             <div className="mock-arrow">➜</div>
//           </div>
//         </div>
//       </section>

//       <section id="features" className="section">
//         <div className="container">
//           <div className="section-head">
//             <span className="eyebrow">Features</span>
//             <h2>Everything you need to collect answers</h2>
//             <p className="muted">Powerful where it matters, simple everywhere else.</p>
//           </div>
//           <div className="feature-grid">
//             {FEATURES.map((f) => (
//               <div key={f.title} className="feature">
//                 <div className="feature-icon">{f.icon}</div>
//                 <h3>{f.title}</h3>
//                 <p>{f.text}</p>
//               </div>
//             ))}
//           </div>
//         </div>
//       </section>

//       <section id="how" className="section section-alt">
//         <div className="container">
//           <div className="section-head">
//             <span className="eyebrow">How it works</span>
//             <h2>From idea to responses in three steps</h2>
//           </div>
//           <div className="steps">
//             {STEPS.map((s) => (
//               <div key={s.n} className="step">
//                 <div className="step-n">{s.n}</div>
//                 <h3>{s.title}</h3>
//                 <p>{s.text}</p>
//               </div>
//             ))}
//           </div>
//         </div>
//       </section>

//       <section id="embed" className="section">
//         <div className="container embed-demo">
//           <div>
//             <span className="eyebrow">Embed</span>
//             <h2>Put your form on any website</h2>
//             <p className="muted">
//               Every form gets a public link and a ready-made iframe snippet. Paste it into WordPress, Webflow,
//               Wix, Notion or plain HTML — the form resizes itself automatically.
//             </p>
//             <Link href="/signup" className="btn btn-primary">Create your first form</Link>
//           </div>
//           <pre className="code-sample">{`<iframe
//   src="https://your-site.com/f/FORM_ID?embed=1"
//   width="100%" height="640"
//   style="border:0;max-width:100%"
//   title="My form"
// ></iframe>`}</pre>
//         </div>
//       </section>

//       <section className="cta">
//         <div className="container cta-inner">
//           <h2>Ready to stop copy-pasting responses?</h2>
//           <p>Create your free Softmax Forms account and build your first form in under two minutes.</p>
//           <Link href="/signup" className="btn btn-white btn-lg">Get started free</Link>
//         </div>
//       </section>

//       <footer className="footer">
//         <div className="container footer-inner">
//           <Logo size={26} />
//           <span className="muted">© {new Date().getFullYear()} Softmax Forms. All rights reserved.</span>
//         </div>
//       </footer>
//     </>
//   );
// }
