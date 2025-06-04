import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { auth, db } from '../firebase';
import {
  onAuthStateChanged,
  signOut,
} from 'firebase/auth';
import {
  doc,
  onSnapshot,
  collection,
  query,
  orderBy,
  limit,
  getDocs,
} from 'firebase/firestore';
import styles from '../styles/Dashboard.module.scss';
import ChatroomPanel from '../components/ChatroomPanel';


const Dashboard = () => {
  const [userEmail, setUserEmail] = useState('');
  const [unread, setUnread] = useState({ messages: 0, journal: 0 });
  const [recentMessages, setRecentMessages] = useState<any[]>([]);
  const [recentJournal, setRecentJournal] = useState<any[]>([]);
  const [selectedChatroom, setSelectedChatroom] = useState<string | null>(null);
  const [chatrooms, setChatrooms] = useState<{ id: string; name: string }[]>([]);
  const navigate = useNavigate();

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async user => {
      if (!user) return navigate('/login');

      setUserEmail(user.email || 'Anonymous');

     
      const metaRef = doc(db, 'users', user.uid, 'metadata', 'notifications');
      const unsubMeta = onSnapshot(metaRef, (docSnap) => {
        const data = docSnap.data();
        if (data) {
          setUnread({
            messages: data.unreadMessages || 0,
            journal: data.unreadJournalEntries || 0,
          });
        }
      });

      const msgQuery = query(
        collection(db, 'chatrooms', 'general', 'messages'),
        orderBy('timestamp', 'desc'),
        limit(3)
      );
      const unsubMessages = onSnapshot(msgQuery, (snapshot) => {
        setRecentMessages(snapshot.docs.map(doc => doc.data()));
      });

      const journalQuery = query(
        collection(db, 'users', user.uid, 'journal'),
        orderBy('createdAt', 'desc'),
        limit(2)
      );
      const unsubJournal = onSnapshot(journalQuery, (snapshot) => {
        setRecentJournal(snapshot.docs.map(doc => doc.data()));
      });

      const chatroomSnap = await getDocs(collection(db, 'chatrooms'));
      setChatrooms(chatroomSnap.docs.map(doc => ({ id: doc.id, name: doc.data().name || doc.id })));

      return () => {
        unsubMeta();
        unsubMessages();
        unsubJournal();
      };
    });

    return () => unsubAuth();
  }, [navigate]);

  const handleLogout = async () => {
    await signOut(auth);
    navigate('/login');
  };

  return (
    <div className={styles.dashboard}>
      <aside className={styles.sidebar}>
        <h2>TherapyApp</h2>
        <ul>
          <li onClick={() => navigate('/dashboard')}>🏠 Dashboard</li>
          <li onClick={() => setSelectedChatroom('general')}>
            💬 Chatrooms
            {unread.messages > 0 && <span className={styles.badge}>{unread.messages}</span>}
          </li>
          <li onClick={() => navigate('/therapists')}>🧑‍⚕️ Therapists</li>
          <li onClick={() => navigate('/journal')}>
            📔 Journal
            {unread.journal > 0 && <span className={styles.badge}>{unread.journal}</span>}
          </li>
        </ul>
      </aside>

      <main className={styles.main}>
        <header className={styles.header}>
          <span>Welcome, {userEmail}</span>
          <button onClick={handleLogout}>Logout</button>
        </header>

        <div className={styles.splitPanel}>
          <section className={styles.workspace}>
            <h1>Your Space</h1>
            <div className={styles.tools}>
              {chatrooms.map((room) => (
                <div key={room.id} onClick={() => setSelectedChatroom(room.id)}>
                  💬 {room.name}
                </div>
              ))}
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

          {selectedChatroom && (
            <aside className={styles.chatroomPane}>
              <ChatroomPanel
                roomId={selectedChatroom}
                onClose={() => setSelectedChatroom(null)}
              />
            </aside>
          )}
        </div>
      </main>
    </div>
  );
};

export default Dashboard;
