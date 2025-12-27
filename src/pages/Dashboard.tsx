import React, { useEffect, useState } from 'react';
import { auth, db } from '../firebase';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { collection, doc, getDoc, getDocs, query, orderBy, limit, onSnapshot, where } from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';
import styles from '../styles/Dashboard.module.scss';

const Dashboard = () => {
  const [userName, setUserName] = useState('');
  const [recentMessages, setRecentMessages] = useState<any[]>([]);
  const [recentJournal, setRecentJournal] = useState<any[]>([]);
  const navigate = useNavigate();

  useEffect(() => {
    let apptUnsub: (() => void) | null = null;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        const userRef = doc(db, 'users', user.uid);
        const snap = await getDoc(userRef);
        setUserName(snap.exists() ? snap.data().name || user.email : user.email);

        // Recent messages
        const msgQuery = query(
          collection(db, 'chatrooms', 'general', 'messages'),
          orderBy('timestamp', 'desc'),
          limit(3)
        );
        const msgSnap = await getDocs(msgQuery);
        setRecentMessages(msgSnap.docs.map(doc => doc.data()));

        // Recent journal entries
        const journalQuery = query(
          collection(db, 'users', user.uid, 'journal'),
          orderBy('createdAt', 'desc'),
          limit(2)
        );
        const journalSnap = await getDocs(journalQuery);
        setRecentJournal(journalSnap.docs.map(doc => doc.data()));

        // Listen for appointment start events for this user and navigate into video session
        const apptQuery = query(
          collection(db, 'appointments'),
          where('userId', '==', user.uid),
          where('status', '==', 'started')
        );
        apptUnsub = onSnapshot(apptQuery, (snap) => {
          if (!snap.empty) {
            const docSnap = snap.docs[0];
            const data = docSnap.data() as any;
            const startedAt = data.startedAt?.toDate();
            const now = new Date();
            const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
            if (startedAt && startedAt > oneHourAgo) {
              const room = data.room || `therapy-${docSnap.id}`;
              navigate(`/video-session?room=${room}`);
            }
          }
        });
      } else {
        setUserName('Guest');
        // No data fetching for guests
      }
    });

    return () => {
      unsubscribe();
      if (typeof apptUnsub === 'function') apptUnsub();
    };
  }, [navigate]);

  const handleLogout = async () => {
    await signOut(auth);
    navigate('/login');
  };

  return (
    <Layout>
      <div className={styles.dashboardContainer}>
        <header className={styles.header}>
          <div>
            <h1>Welcome, {userName}</h1>
            <p>Your personal space to connect, reflect, and grow.</p>
          </div>
          <button className={styles.logoutBtn} onClick={handleLogout}>Logout</button>
        </header>

        <div className={styles.overviewCards}>
          <div className={styles.card} onClick={() => navigate('/dashboard/messages')}>
            <h3>💬 Join Chatrooms</h3>
            <p>Connect with the community</p>
          </div>
          <div className={styles.card} onClick={() => navigate('/dashboard/find-therapists')}>
            <h3>🧑‍⚕️ Find Therapists</h3>
            <p>Book a private session</p>
          </div>
          <div className={styles.card} onClick={() => navigate('/dashboard/journal')}>
            <h3>📔 My Journal</h3>
            <p>Write and reflect</p>
          </div>
        </div>

        <section className={styles.recentSection}>
          <h2>Recent Messages</h2>
          <ul>
            {recentMessages.length > 0 ? recentMessages.map((msg, i) => (
              <li key={i}>
                <strong>{msg.sender || 'Anonymous'}:</strong> {msg.text}
              </li>
            )) : <p>No recent messages yet.</p>}
          </ul>

          <h2>Recent Journal Entries</h2>
          <ul>
            {recentJournal.length > 0 ? recentJournal.map((entry, i) => (
              <li key={i}>
                <strong>{entry.title || 'Untitled'}</strong> — {entry.content?.slice(0, 50)}...
              </li>
            )) : <p>No recent journal entries yet.</p>}
          </ul>
        </section>
      </div>
    </Layout>
  );
};

export default Dashboard;
