import React, { useEffect, useState, ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { auth, db } from '../firebase';
import { doc, getDoc } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';

const RoleGuard = ({
  allowedRole,
  children,
}: {
  allowedRole: 'client' | 'therapist';
  children: ReactNode;
}) => {
  const [role, setRole] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!mounted) return;
      if (!user) {
        setRole('unauth');
        return;
      }

      try {
        // Check therapists collection first
        const therapistRef = doc(db, 'therapists', user.uid);
        const therapistSnap = await getDoc(therapistRef);
        if (!mounted) return;
        if (therapistSnap.exists()) {
          setRole('therapist');
          return;
        }

        // Fallback to users collection
        const userRef = doc(db, 'users', user.uid);
        const userSnap = await getDoc(userRef);
        if (!mounted) return;
        if (userSnap.exists()) {
          const data = userSnap.data() as any;
          if (data.role === 'therapist') {
            setRole('therapist');
            return;
          }
          setRole(data.role || 'client');
          return;
        }

        // Default to client if no profile documents exist
        setRole('client');
      } catch (err) {
        console.error('Failed to fetch user role', err);
        setRole('client');
      }
    });

    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  if (role === null) return <p>Loading...</p>;
  if (role === 'unauth') return <>{children}</>; // Allow access without sign-in
  if (role !== allowedRole && !(allowedRole === 'client' && role === 'user')) {
    // Redirect user to their appropriate dashboard
    const target = role === 'therapist' ? '/therapist' : '/dashboard';
    return <Navigate to={target} replace />;
  }

  return <>{children}</>;
};

export default RoleGuard;
