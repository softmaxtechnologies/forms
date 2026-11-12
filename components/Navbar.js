'use client';
import Link from 'next/link';
import Logo from './Logo';
import { useAuth } from './AuthProvider';

export default function Navbar({ variant = 'site' }) {
  const { user, profile, loading, logout } = useAuth();
  const name = profile?.name || user?.displayName || user?.email || '';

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
          </nav>
        )}

        <div className="nav-right">
          {loading ? null : user ? (
            variant === 'app' ? (
              <>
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
              <Link className="btn btn-primary btn-sm" href="/dashboard">Open dashboard</Link>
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
