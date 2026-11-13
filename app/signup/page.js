// 'use client';
// import { useEffect } from 'react';
// import { useRouter } from 'next/navigation';
// import AuthShell from '@/components/AuthShell';
// import AuthPanel from '@/components/AuthPanel';
// import { useAuth } from '@/components/AuthProvider';

// export default function SignupPage() {
//   const { user, loading } = useAuth();
//   const router = useRouter();

//   useEffect(() => {
//     if (!loading && user) router.replace('/dashboard');
//   }, [loading, user, router]);

//   return (
//     <AuthShell title="Create your account" subtitle="Free forever for personal use. No credit card needed.">
//       <AuthPanel mode="signup" switchHref="/login" />
//     </AuthShell>
//   );
// }
'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Logo from '@/components/Logo';
import { useAuth } from '@/components/AuthProvider';

export default function PendingPage() {
  const { user, approvalStatus, loading, logout, refreshProfile } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace('/login');
    else if (approvalStatus === 'approved') router.replace('/dashboard');
    else if (approvalStatus === 'rejected') router.replace('/rejected');
  }, [loading, user, approvalStatus, router]);

  return (
    <div className="approval-page">
      <div className="approval-bg" aria-hidden="true" />
      <div className="approval-card">
        <Link href="/" className="approval-logo">
          <Logo size={36} />
        </Link>

        <div className="approval-icon">⏳</div>

        <h1>You&apos;re almost in!</h1>
        <p className="muted">
          Your account is pending admin approval. We&apos;ve received your request — it usually takes
          a short while. This page will refresh automatically.
        </p>

        <div className="approval-note">
          <b>Tip:</b> Come back in a few minutes and refresh this page.
        </div>

        <div className="btn-row" style={{ justifyContent: 'center', marginTop: 20 }}>
          <button className="btn btn-primary" onClick={() => refreshProfile()}>
            ↻ Check again
          </button>
          <button className="btn btn-ghost" onClick={logout}>
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}