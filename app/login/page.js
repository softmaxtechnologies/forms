// 'use client';
// import { useEffect } from 'react';
// import { useRouter } from 'next/navigation';
// import AuthShell from '@/components/AuthShell';
// import AuthPanel from '@/components/AuthPanel';
// import { useAuth } from '@/components/AuthProvider';

// export default function LoginPage() {
//   const { user, loading } = useAuth();
//   const router = useRouter();

//   useEffect(() => {
//     if (!loading && user) router.replace('/dashboard');
//   }, [loading, user, router]);

//   return (
//     <AuthShell title="Welcome back" subtitle="Log in to manage your forms and responses.">
//       <AuthPanel mode="login" switchHref="/signup" />
//     </AuthShell>
//   );
// }
'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import AuthShell from '@/components/AuthShell';
import AuthPanel from '@/components/AuthPanel';
import { useAuth } from '@/components/AuthProvider';

export default function LoginPage() {
  const { user, approvalStatus, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!user) return;
    if (approvalStatus === 'approved') router.replace('/dashboard');
    else if (approvalStatus === 'pending') router.replace('/pending');
    else if (approvalStatus === 'rejected') router.replace('/rejected');
  }, [loading, user, approvalStatus, router]);

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in with Google to manage your forms and responses."
    >
      <AuthPanel />
    </AuthShell>
  );
}