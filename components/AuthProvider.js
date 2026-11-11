'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signInWithPopup,
  signOut,
  sendPasswordResetEmail,
} from 'firebase/auth';
import { getAuthInstance, getGoogleProvider } from '@/lib/firebase';
import { apiFetch } from '@/lib/api';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null); // Firebase user
  const [profile, setProfile] = useState(null); // row from our `users` collection
  const [loading, setLoading] = useState(true);

  // Creates the user's row in Firestore (`users/{uid}`) on first sign-in, returns it afterwards.
  const syncProfile = useCallback(async (name, setName = false) => {
    try {
      const res = await apiFetch('/api/me', { method: 'POST', body: { name, setName } });
      setProfile(res.profile);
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
        if (u) await syncProfile(u.displayName || undefined);
        else setProfile(null);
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
      loading,
      refreshProfile: () => syncProfile(),
      login: (email, password) => signInWithEmailAndPassword(getAuthInstance(), email, password),
      signup: async (name, email, password) => {
        const cred = await createUserWithEmailAndPassword(getAuthInstance(), email, password);
        await updateProfile(cred.user, { displayName: name });
        await syncProfile(name, true);
        return cred.user;
      },
      loginGoogle: () => signInWithPopup(getAuthInstance(), getGoogleProvider()),
      logout: () => signOut(getAuthInstance()),
      resetPassword: (email) => sendPasswordResetEmail(getAuthInstance(), email),
    }),
    [user, profile, loading, syncProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
