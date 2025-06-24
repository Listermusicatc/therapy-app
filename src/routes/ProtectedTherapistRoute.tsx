// src/routes/ProtectedTherapistRoute.tsx
import React, { useEffect, useState, ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { auth, db } from '../firebase';
import { doc, getDoc } from 'firebase/firestore';

interface ProtectedRouteProps {
  children: ReactNode;
}

const ProtectedTherapistRoute: React.FC<ProtectedRouteProps> = ({ children }) => {
  const [loading, setLoading] = useState(true);
  const [isTherapist, setIsTherapist] = useState(false);

  useEffect(() => {
    const checkRole = async () => {
      const user = auth.currentUser;
      if (user) {
        const docRef = doc(db, 'users', user.uid);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists() && docSnap.data().role === 'therapist') {
          setIsTherapist(true);
        }
      }
      setLoading(false);
    };

    checkRole();
  }, []);

  if (loading) return <p>Loading...</p>;

  return isTherapist ? <>{children}</> : <Navigate to="/login" replace />;
};

export default ProtectedTherapistRoute;
