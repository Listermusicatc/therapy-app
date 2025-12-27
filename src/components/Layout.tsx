import { useEffect, useState } from 'react';
import { auth, db } from '../firebase';
import { doc, getDoc } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { useNavigate } from 'react-router-dom';
import ClientSidebar from './ClientSidebar';
import TherapistSidebar from './TherapistSidebar';
import styles from '../styles/Layout.module.scss';

const Layout = ({ children }: { children: React.ReactNode }) => {
  const [role, setRole] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        const userRef = doc(db, 'users', user.uid);
        const userSnap = await getDoc(userRef);
        if (userSnap.exists()) {
          const userData = userSnap.data();
          if (userData.role) {
            setRole(userData.role);
          } else {
            setRole('user');
          }
        } else {
          setRole('user');
        }
      } else {
        setRole('user'); // Allow access as guest/client
      }
    });

    return () => unsubscribe();
  }, []);

  if (role === null) {
    return (
      <div className={styles.spinnerContainer}>
        <div className={styles.loader}></div>
      </div>
    );
  }

  return (
    <div className={styles.layout}>
      {role === 'therapist' ? <TherapistSidebar /> : <ClientSidebar />}
      <main className={styles.main}>{children}</main>
    </div>
  );
};

export default Layout;
