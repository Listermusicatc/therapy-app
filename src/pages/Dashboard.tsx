import React, { useEffect, useState } from 'react';
import { auth, db } from '../firebase';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { collection, doc, getDoc, getDocs, query, orderBy, limit, onSnapshot, where, updateDoc } from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';
import styles from '../styles/Dashboard.module.scss';
import { useToast } from '../context/ToastContext';

const Dashboard: React.FC = () => {
  const [userName, setUserName] = useState('');
  const [recentMessages, setRecentMessages] = useState<any[]>([]);
  const [recentJournal, setRecentJournal] = useState<any[]>([]);
  const navigate = useNavigate();
  const toast = useToast();
  const [joinPrompt, setJoinPrompt] = useState<{ room: string; apptId: string } | null>(null);
  const [lastPromptAppt, setLastPromptAppt] = useState<string | null>(null);

  useEffect(() => {
    let apptUnsub: (() => void) | null = null;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        const userRef = doc(db, 'users', user.uid);
        const snap = await getDoc(userRef);
        setUserName(snap.exists() ? snap.data().name || user.email : user.email);

        // Check for pending join request from sessionStorage
        const pendingJoin = sessionStorage.getItem('pendingJoin');
        if (pendingJoin) {
          try {
            const joinData = JSON.parse(pendingJoin);
            const timestamp = joinData.timestamp;
            const now = Date.now();
            // Only show if less than 5 minutes old
            if (now - timestamp < 5 * 60 * 1000) {
              setJoinPrompt({ room: joinData.room, apptId: joinData.apptId });
              setLastPromptAppt(joinData.apptId);
            } else {
              sessionStorage.removeItem('pendingJoin');
            }
          } catch (e) {
            sessionStorage.removeItem('pendingJoin');
          }
        }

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

        // Check for past appointments and mark as cancelled
        const apptQueryAll = query(
          collection(db, 'appointments'),
          where('userId', '==', user.uid)
        );
        const apptSnap = await getDocs(apptQueryAll);
        const now = new Date();
        for (const docSnap of apptSnap.docs) {
          const appt = docSnap.data() as any;
          if ((appt.status === 'pending' || appt.status === 'confirmed') && appt.date && appt.time) {
            const apptDateTime = new Date(`${appt.date} ${appt.time}`);
            if (apptDateTime < now) {
              try {
                const apptRef = doc(db, 'appointments', docSnap.id);
                await updateDoc(apptRef, { status: 'cancelled' });
              } catch (err) {
                console.error('Failed to cancel past appointment', err);
              }
            }
          }
        }

        // Listen for appointment start events for this user and prompt to join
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
              const token = data.roomToken || '';
              const room = token || `therapy-${docSnap.id}`;
              // avoid prompting repeatedly for same appt
              if (lastPromptAppt !== docSnap.id) {
                setLastPromptAppt(docSnap.id);
                setJoinPrompt({ room, apptId: docSnap.id });
                toast.push({ message: 'Your therapist started a session — join now', type: 'info' });

                // Store in sessionStorage for cross-page persistence
                sessionStorage.setItem('pendingJoin', JSON.stringify({
                  room,
                  apptId: docSnap.id,
                  timestamp: Date.now()
                }));
              }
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
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate]);

  const handleJoin = (room?: string) => {
    if (!room && !joinPrompt) return;
    const roomToJoin = room || joinPrompt?.room;
    if (!roomToJoin) return;
    setJoinPrompt(null);
    sessionStorage.removeItem('pendingJoin');
    navigate(`/video-session?room=${roomToJoin}`);
  };

  const dismissPrompt = () => {
    setJoinPrompt(null);
    sessionStorage.removeItem('pendingJoin');
  };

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
        {joinPrompt && (
          <div className={styles.joinPromptOverlay}>
            <div className={styles.joinPrompt}>
              <p>Your therapist started a session.</p>
              <div className={styles.joinPromptButtons}>
                <button onClick={() => handleJoin(joinPrompt.room)}>Join Now</button>
                <button onClick={dismissPrompt}>Dismiss</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
};

export default Dashboard;
