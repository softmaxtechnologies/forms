'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { getAuthInstance, getGoogleProvider } from '@/lib/firebase';
import { apiFetch } from '@/lib/api';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

const MESSAGES = {
  'auth/popup-closed-by-user': 'The sign-in window was closed before finishing.',
  'auth/cancelled-popup-request': 'The sign-in window was closed before finishing.',
  'auth/popup-blocked': 'Your browser blocked the sign-in popup. Allow popups and try again.',
  'auth/network-request-failed': 'Network error. Check your internet connection.',
  'auth/unauthorized-domain':
    'This domain is not authorised. Please contact support.',
  'auth/operation-not-allowed':
    'Google sign-in is not enabled yet. Please contact support.',
  'auth/invalid-api-key': 'Configuration error. Please contact support.',
};

export const authMessage = (e) =>
  MESSAGES[e?.code] ||
  (e?.message ? String(e.message).replace('Firebase: ', '') : 'Something went wrong. Please try again.');

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null); // Firebase user
  const [profile, setProfile] = useState(null); // users/{uid} doc
  const [activePlan, setActivePlan] = useState(null); // effective plan + features
  const [plans, setPlans] = useState([]);
  const [paymentConfig, setPaymentConfig] = useState(null);
  const [approvalStatus, setApprovalStatus] = useState('loading'); // loading | pending | approved | rejected
  const [loading, setLoading] = useState(true);

  // Fetch / refresh profile + approval status + plan facilities
  const syncProfile = useCallback(async () => {
    try {
      const res = await apiFetch('/api/me', { method: 'POST', body: {} });
      setProfile(res.profile);
      setActivePlan(res.activePlan || null);
      setPlans(res.plans || []);
      setPaymentConfig(res.paymentConfig || null);
      if (res.profile?.rejected) {
        setApprovalStatus('rejected');
      } else if (res.profile?.approved === false) {
        setApprovalStatus('pending');
      } else {
        setApprovalStatus('approved');
      }
      return res.profile;
    } catch (e) {
      console.error('Could not sync profile', e);
      return null;
    }
  }, []);

  useEffect(() => {
    let unsubscribe = () => {};
    try {
      unsubscribe = onAuthStateChanged(getAuthInstance(), async (u) => {
        setUser(u);
        if (u) {
          await syncProfile();
        } else {
          setProfile(null);
          setActivePlan(null);
          setApprovalStatus('loading');
        }
        setLoading(false);
      });
    } catch (e) {
      console.error('Firebase is not configured correctly', e);
      setLoading(false);
    }
    return () => unsubscribe();
  }, [syncProfile]);

  const value = useMemo(
    () => ({
      user,
      profile,
      activePlan,
      plans,
      paymentConfig,
      approvalStatus,
      loading,
      refreshProfile: syncProfile,
      loginGoogle: () => signInWithPopup(getAuthInstance(), getGoogleProvider()),
      logout: () => signOut(getAuthInstance()),
    }),
    [user, profile, activePlan, plans, paymentConfig, approvalStatus, loading, syncProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}



// 'use client';
// import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
// import {
//   onAuthStateChanged,
//   signInWithEmailAndPassword,
//   createUserWithEmailAndPassword,
//   updateProfile,
//   signInWithPopup,
//   signOut,
//   sendPasswordResetEmail,
// } from 'firebase/auth';
// import { getAuthInstance, getGoogleProvider } from '@/lib/firebase';
// import { apiFetch } from '@/lib/api';

// const AuthContext = createContext(null);
// export const useAuth = () => useContext(AuthContext);

// export default function AuthProvider({ children }) {
//   const [user, setUser] = useState(null); // Firebase user
//   const [profile, setProfile] = useState(null); // row from our `users` collection
//   const [loading, setLoading] = useState(true);

//   // Creates the user's row in Firestore (`users/{uid}`) on first sign-in, returns it afterwards.
//   const syncProfile = useCallback(async (name, setName = false) => {
//     try {
//       const res = await apiFetch('/api/me', { method: 'POST', body: { name, setName } });
//       setProfile(res.profile);
//       return res.profile;
//     } catch (e) {
//       console.error('Could not sync profile', e);
//       return null;
//     }
//   }, []);

//   useEffect(() => {
//     let unsubscribe = () => {};
//     try {
//       unsubscribe = onAuthStateChanged(getAuthInstance(), async (u) => {
//         setUser(u);
//         if (u) await syncProfile(u.displayName || undefined);
//         else setProfile(null);
//         setLoading(false);
//       });
//     } catch (e) {
//       console.error('Firebase is not configured correctly', e);
//       setLoading(false);
//     }
//     return () => unsubscribe();
//   }, [syncProfile]);

//   const value = useMemo(
//     () => ({
//       user,
//       profile,
//       loading,
//       refreshProfile: () => syncProfile(),
//       login: (email, password) => signInWithEmailAndPassword(getAuthInstance(), email, password),
//       signup: async (name, email, password) => {
//         const cred = await createUserWithEmailAndPassword(getAuthInstance(), email, password);
//         await updateProfile(cred.user, { displayName: name });
//         await syncProfile(name, true);
//         return cred.user;
//       },
//       loginGoogle: () => signInWithPopup(getAuthInstance(), getGoogleProvider()),
//       logout: () => signOut(getAuthInstance()),
//       resetPassword: (email) => sendPasswordResetEmail(getAuthInstance(), email),
//     }),
//     [user, profile, loading, syncProfile]
//   );

//   return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
// }
