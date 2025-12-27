import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, db } from '../firebase';
import { doc, getDoc } from 'firebase/firestore';

export enum Role {
  Client = 'client',
  Therapist = 'therapist',
}

type RoleContextValue = {
  role: Role | 'user' | null;
  loading: boolean;
};

const RoleContext = createContext<RoleContextValue | undefined>(undefined);

export const RoleProvider = ({ children }: { children: ReactNode }) => {
  const [role, setRole] = useState<Role | 'user' | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setRole('user');
        setLoading(false);
        return;
      }
      try {
        const ref = doc(db, 'users', user.uid);
        const snap = await getDoc(ref);
        if (snap.exists()) {
          const data = snap.data();
          if (data?.role === Role.Therapist) setRole(Role.Therapist);
          else if (data?.role === Role.Client) setRole(Role.Client);
          else setRole('user');
        } else {
          setRole('user');
        }
      } catch (err) {
        console.error('Failed to load role', err);
        setRole('user');
      }
      setLoading(false);
    });

    return () => unsub();
  }, []);

  return <RoleContext.Provider value={{ role, loading }}>{children}</RoleContext.Provider>;
};

export const useRole = () => {
  const ctx = useContext(RoleContext);
  if (!ctx) throw new Error('useRole must be used within RoleProvider');
  return ctx;
};
