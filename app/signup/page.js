'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import AuthShell from '@/components/AuthShell';
import AuthPanel from '@/components/AuthPanel';
import { useAuth } from '@/components/AuthProvider';

export default function SignupPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && user) router.replace('/dashboard');
  }, [loading, user, router]);

  return (
    <AuthShell title="Create your account" subtitle="Free forever for personal use. No credit card needed.">
      <AuthPanel mode="signup" switchHref="/login" />
    </AuthShell>
  );
}
