'use client';
import Link from 'next/link';
import Logo from './Logo';
import { useAuth } from './AuthProvider';

const PLAN_PILLS = {
  admin: { icon: '🛡️', label: 'Admin', bg: '#CCFBF1', color: '#0F766E', border: '#5EEAD4' },
  free: { icon: '🔒', label: 'Free', bg: '#F1F5F9', color: '#475569', border: '#CBD5E1' },
  silver: { icon: '🥈', label: 'Silver', bg: '#EFF6FF', color: '#0369A1', border: '#93C5FD' },
  gold: { icon: '👑', label: 'Gold', bg: '#FEF3C7', color: '#B45309', border: '#FCD34D' },
  platinum: { icon: '💎', label: 'Platinum', bg: '#F3E8FF', color: '#6C4CF5', border: '#C4B5FD' },
};

export default function Navbar({ variant = 'site' }) {
  const { user, profile, activePlan, loading, logout } = useAuth();
  const name = profile?.name || user?.displayName || user?.email || '';
  const pillKey = profile?.isAdmin ? 'admin' : (activePlan?.id || profile?.plan || 'free');
  const pill = PLAN_PILLS[pillKey] || PLAN_PILLS.free;

  return (
    <header className={`nav ${variant === 'app' ? 'nav-app' : ''}`}>
      <div className="container nav-inner">
        <Link href={variant === 'app' ? '/dashboard' : '/'} aria-label="Softmax Forms home">
          <Logo size={42} />
        </Link>

        {variant === 'site' && (
          <nav className="nav-links">
            <a href="#features">Features</a>
            <a href="#how">How it works</a>
            <a href="#embed">Embed</a>
            <Link href="/plans">Plans</Link>
          </nav>
        )}

        <div className="nav-right">
          {loading ? null : user ? (
            variant === 'app' ? (
              <>
                <Link
                  className="btn btn-sm"
                  href="/plans"
                  style={{
                    background: pill.bg,
                    color: pill.color,
                    border: `1px solid ${pill.border}`,
                    fontWeight: 700,
                  }}
                >
                  <span>{pill.icon}</span> {pill.label} Plan
                </Link>
                {profile?.isAdmin && (
                  <Link className="btn btn-primary btn-sm" href="/admin">
                    Admin Console
                  </Link>
                )}
                {profile?.photoURL ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className="avatar" src={profile.photoURL} alt="" referrerPolicy="no-referrer" />
                ) : (
                  <div className="avatar" title={name}>{name.charAt(0).toUpperCase()}</div>
                )}
                <span className="nav-name">{name}</span>
                <button className="btn btn-ghost btn-sm" onClick={logout}>Log out</button>
              </>
            ) : (
              <>
                {profile?.isAdmin && (
                  <Link className="btn btn-ghost btn-sm" href="/admin">Admin Console</Link>
                )}
                <Link className="btn btn-primary btn-sm" href="/dashboard">Open dashboard</Link>
              </>
            )
          ) : (
            <>
              <Link className="btn btn-ghost btn-sm" href="/login">Log in</Link>
              <Link className="btn btn-primary btn-sm" href="/signup">Get started free</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
