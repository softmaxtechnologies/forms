'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useAuth } from './AuthProvider';
import { authMessage } from './AuthProvider';

export function GoogleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z" />
    </svg>
  );
}

export default function AuthPanel({ onSuccess }) {
  const { loginGoogle } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function google() {
    setError('');
    setBusy(true);
    try {
      await loginGoogle();
      onSuccess?.();
    } catch (err) {
      setError(authMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-panel">
      <button
        type="button"
        className="btn btn-google btn-block btn-lg"
        onClick={google}
        disabled={busy}
      >
        {busy ? (
          <span className="btn-google-loading">
            <span className="spinner-sm" /> Connecting…
          </span>
        ) : (
          <>
            <GoogleIcon /> Continue with Google
          </>
        )}
      </button>

      {error && (
        <div className="alert alert-error" style={{ marginTop: 16 }}>
          {error}
        </div>
      )}

      <p className="auth-terms">
        By continuing, you agree to our{' '}
        <Link href="/terms">Terms</Link> and <Link href="/privacy">Privacy Policy</Link>.
      </p>
    </div>
  );
}








// 'use client';
// import { useState } from 'react';
// import Link from 'next/link';
// import { useAuth } from './AuthProvider';

// const MESSAGES = {
//   'auth/invalid-credential': 'Email or password is incorrect.',
//   'auth/user-not-found': 'No account found with this email.',
//   'auth/wrong-password': 'Email or password is incorrect.',
//   'auth/email-already-in-use': 'An account with this email already exists. Try logging in instead.',
//   'auth/weak-password': 'Password must be at least 6 characters.',
//   'auth/invalid-email': 'Please enter a valid email address.',
//   'auth/popup-closed-by-user': 'The Google sign-in window was closed before finishing.',
//   'auth/cancelled-popup-request': 'The Google sign-in window was closed before finishing.',
//   'auth/popup-blocked': 'Your browser blocked the sign-in popup. Allow popups and try again.',
//   'auth/too-many-requests': 'Too many attempts. Please wait a bit and try again.',
//   'auth/network-request-failed': 'Network error. Check your internet connection.',
//   'auth/unauthorized-domain': 'This domain is not authorised in Firebase (Authentication → Settings → Authorized domains).',
//   'auth/operation-not-allowed': 'This sign-in method is not enabled in the Firebase console yet.',
//   'auth/invalid-api-key': 'Firebase API key is missing/invalid. Check your .env.local file.',
// };

// export const authMessage = (e) =>
//   MESSAGES[e?.code] || (e?.message ? String(e.message).replace('Firebase: ', '') : 'Something went wrong. Please try again.');

// export function GoogleIcon() {
//   return (
//     <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
//       <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z" />
//       <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
//       <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
//       <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z" />
//     </svg>
//   );
// }

// /**
//  * Sign-in / sign-up form.
//  *  - switchHref: show a link to the other page (used on /login and /signup)
//  *  - switchable: toggle between login/signup inside the component (used inside public forms)
//  */
// export default function AuthPanel({ mode: initialMode = 'login', switchHref, switchable = false, onSuccess }) {
//   const { login, signup, loginGoogle, resetPassword } = useAuth();
//   const [mode, setMode] = useState(initialMode);
//   const [name, setName] = useState('');
//   const [email, setEmail] = useState('');
//   const [password, setPassword] = useState('');
//   const [busy, setBusy] = useState(false);
//   const [error, setError] = useState('');
//   const [info, setInfo] = useState('');

//   async function submit(e) {
//     e.preventDefault();
//     setError('');
//     setInfo('');
//     if (mode === 'signup' && name.trim().length < 2) return setError('Please enter your name.');
//     setBusy(true);
//     try {
//       if (mode === 'signup') await signup(name.trim(), email.trim(), password);
//       else await login(email.trim(), password);
//       onSuccess?.();
//     } catch (err) {
//       setError(authMessage(err));
//     } finally {
//       setBusy(false);
//     }
//   }

//   async function google() {
//     setError('');
//     setInfo('');
//     setBusy(true);
//     try {
//       await loginGoogle();
//       onSuccess?.();
//     } catch (err) {
//       setError(authMessage(err));
//     } finally {
//       setBusy(false);
//     }
//   }

//   async function forgot() {
//     setInfo('');
//     if (!email.trim()) return setError('Type your email above first, then press “Forgot password?”.');
//     try {
//       await resetPassword(email.trim());
//       setError('');
//       setInfo('Password reset email sent. Check your inbox (and spam folder).');
//     } catch (err) {
//       setError(authMessage(err));
//     }
//   }

//   const isSignup = mode === 'signup';

//   return (
//     <div className="auth-panel">
//       <button type="button" className="btn btn-google btn-block" onClick={google} disabled={busy}>
//         <GoogleIcon /> Continue with Google
//       </button>

//       <div className="divider"><span>or use email</span></div>

//       <form onSubmit={submit} noValidate>
//         {isSignup && (
//           <label className="field">
//             <span className="label">Full name</span>
//             <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" autoComplete="name" />
//           </label>
//         )}
//         <label className="field">
//           <span className="label">Email</span>
//           <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" />
//         </label>
//         <label className="field">
//           <span className="label">
//             Password
//             {!isSignup && (
//               <button type="button" className="link-btn" onClick={forgot}>Forgot password?</button>
//             )}
//           </span>
//           <input
//             className="input"
//             type="password"
//             value={password}
//             onChange={(e) => setPassword(e.target.value)}
//             placeholder={isSignup ? 'At least 6 characters' : 'Your password'}
//             autoComplete={isSignup ? 'new-password' : 'current-password'}
//           />
//         </label>

//         {error && <div className="alert alert-error">{error}</div>}
//         {info && <div className="alert alert-ok">{info}</div>}

//         <button className="btn btn-primary btn-block btn-lg" disabled={busy}>
//           {busy ? 'Please wait…' : isSignup ? 'Create account' : 'Log in'}
//         </button>
//       </form>

//       <p className="auth-switch">
//         {isSignup ? 'Already have an account?' : 'New to Softmax Forms?'}{' '}
//         {switchHref ? (
//           <Link href={switchHref}>{isSignup ? 'Log in' : 'Create an account'}</Link>
//         ) : switchable ? (
//           <button type="button" className="link-btn" onClick={() => { setMode(isSignup ? 'login' : 'signup'); setError(''); setInfo(''); }}>
//             {isSignup ? 'Log in' : 'Create an account'}
//           </button>
//         ) : null}
//       </p>
//     </div>
//   );
// }
