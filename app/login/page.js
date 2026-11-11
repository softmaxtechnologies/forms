'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import AuthShell from '@/components/AuthShell';
import AuthPanel from '@/components/AuthPanel';
import { useAuth } from '@/components/AuthProvider';

export default function LoginPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && user) router.replace('/dashboard');
  }, [loading, user, router]);

  return (
    <AuthShell title="Welcome back" subtitle="Log in to manage your forms and responses.">
      <AuthPanel mode="login" switchHref="/signup" />
    </AuthShell>
  );
}
