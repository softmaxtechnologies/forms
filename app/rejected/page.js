'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Logo from '@/components/Logo';
import { useAuth } from '@/components/AuthProvider';

export default function RejectedPage() {
  const { user, approvalStatus, loading, logout } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace('/login');
    else if (approvalStatus === 'approved') router.replace('/dashboard');
    else if (approvalStatus === 'pending') router.replace('/pending');
  }, [loading, user, approvalStatus, router]);

  return (
    <div className="approval-page">
      <div className="approval-bg" aria-hidden="true" />
      <div className="approval-card">
        <Link href="/" className="approval-logo">
          <Logo size={36} />
        </Link>

        <div className="approval-icon approval-icon-error">🚫</div>

        <h1>Access not available</h1>
        <p className="muted">
          This account has not been approved for access. If you believe this is a mistake,
          please reach out to the team.
        </p>

        <div className="btn-row" style={{ justifyContent: 'center', marginTop: 20 }}>
          <button className="btn btn-ghost" onClick={logout}>
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}