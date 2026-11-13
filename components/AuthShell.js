import Link from 'next/link';
import Logo from './Logo';

export default function AuthShell({ title, subtitle, children }) {
  return (
    <div className="auth-page">
      <aside className="auth-aside">
        <Link href="/" className="auth-aside-logo">
          <Logo />
        </Link>
        <div className="auth-aside-body">
          <h2>Forms that keep your responses safe. Automatically.</h2>
          <ul>
            <li><span>✓</span> Build forms in seconds — or let AI build them for you</li>
            <li><span>✓</span> Every response is safely backed up</li>
            <li><span>✓</span> Control who can respond with sign-in and captcha</li>
          </ul>
        </div>
        <p className="auth-aside-foot">© Softmax Forms</p>
      </aside>

      <main className="auth-main">
        <div className="auth-card">
          <Link href="/" className="auth-logo-mobile">
            <Logo />
          </Link>
          <h1>{title}</h1>
          <p className="muted">{subtitle}</p>
          {children}
        </div>
      </main>
    </div>
  );
}









// import Link from 'next/link';
// import Logo from './Logo';

// export default function AuthShell({ title, subtitle, children }) {
//   return (
//     <div className="auth-page">
//       <aside className="auth-aside">
//         <Link href="/" className="auth-aside-logo"><Logo /></Link>
//         <div className="auth-aside-body">
//           <h2>Forms that fill your Google Sheet. Automatically.</h2>
//           <ul>
//             <li><span>✓</span> Every response lands in your own Google Drive</li>
//             <li><span>✓</span> Require sign-in or captcha with one switch</li>
//             <li><span>✓</span> Embed any form on your site with an iframe</li>
//           </ul>
//         </div>
//         <p className="auth-aside-foot">© Softmax Forms</p>
//       </aside>

//       <main className="auth-main">
//         <div className="auth-card">
//           <Link href="/" className="auth-logo-mobile"><Logo /></Link>
//           <h1>{title}</h1>
//           <p className="muted">{subtitle}</p>
//           {children}
//         </div>
//       </main>
//     </div>
//   );
// }
