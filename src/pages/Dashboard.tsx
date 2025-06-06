import React, { useEffect, useState } from 'react';
import { auth, db } from '../firebase';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { collection, doc, getDoc, getDocs, query, orderBy, limit } from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import styles from '../styles/Dashboard.module.scss';

const Dashboard = () => {
  const [userEmail, setUserEmail] = useState('');
  const [unread, setUnread] = useState({ messages: 0, journal: 0 });
  const [recentMessages, setRecentMessages] = useState<any[]>([]);
  const [recentJournal, setRecentJournal] = useState<any[]>([]);
  const navigate = useNavigate();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setUserEmail(user.email || 'Anonymous');

        // Get unread counts
        const metaRef = doc(db, 'users', user.uid, 'metadata', 'notifications');
        const metaSnap = await getDoc(metaRef);
        if (metaSnap.exists()) {
          const data = metaSnap.data();
          setUnread({
            messages: data.unreadMessages || 0,
            journal: data.unreadJournalEntries || 0,
          });
        }

        // Get recent messages
        const msgQuery = query(
          collection(db, 'chatrooms', 'general', 'messages'),
          orderBy('timestamp', 'desc'),
          limit(3)
        );
        const msgSnap = await getDocs(msgQuery);
        setRecentMessages(msgSnap.docs.map(doc => doc.data()));

        // Get recent journal entries
        const journalQuery = query(
          collection(db, 'users', user.uid, 'journal'),
          orderBy('createdAt', 'desc'),
          limit(2)
        );
        const journalSnap = await getDocs(journalQuery);
        setRecentJournal(journalSnap.docs.map(doc => doc.data()));
      } else {
        navigate('/login');
      }
    });

    return () => unsubscribe();
  }, [navigate]);

  const handleLogout = async () => {
    await signOut(auth);
    navigate('/login');
  };

  return (
    <div className={styles.dashboardPage}>
      <header className={styles.header}>
        <span>Welcome, {userEmail}</span>
        <button onClick={handleLogout}>Logout</button>
      </header>

      <section className={styles.workspace}>
        <h1>Your Space</h1>

        <div className={styles.tools}>
          <div onClick={() => navigate('/chatrooms')}>💬 Join Chatroom</div>
          <div onClick={() => navigate('/therapists')}>🧑‍⚕️ Find Therapist</div>
          <div onClick={() => navigate('/journal')}>📔 View Journal</div>
        </div>

        <div className={styles.recentSection}>
          <h3>📨 Recent Messages</h3>
          <ul>
            {recentMessages.map((msg, i) => (
              <li key={i}>
                <strong>{msg.sender || 'Anonymous'}:</strong> {msg.text}
              </li>
            ))}
          </ul>

          <h3>📝 Recent Journal Entries</h3>
          <ul>
            {recentJournal.map((entry, i) => (
              <li key={i}>
                <strong>{entry.title || 'Untitled'}</strong> — {entry.content?.slice(0, 50)}...
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
};

export default Dashboard;
