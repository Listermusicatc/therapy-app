import React, { useEffect, useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import Layout from '../components/Layout';
import ChatroomPanel from '../components/ChatroomPanel';
import styles from '../styles/Chatrooms.module.scss';

const Chatrooms = () => {
  const [chatrooms, setChatrooms] = useState<{ id: string; name: string; description?: string }[]>([]);
  const [selectedChatroom, setSelectedChatroom] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchChatrooms = async () => {
      const snapshot = await getDocs(collection(db, 'chatrooms'));
      const rooms = snapshot.docs.map(doc => ({
        id: doc.id,
        name: doc.data().name || doc.id,
        description: doc.data().description || '',
      }));
      setChatrooms(rooms);
      setLoading(false);
    };
    fetchChatrooms();
  }, []);

  return (
    <Layout>
      <div className={styles.chatroomsPage}>
        <h1>Explore Chatrooms</h1>
        <p>Select a space to join conversations, get support, or share anonymously.</p>

        <div className={styles.panelLayout}>
          {loading ? (
            <p className={styles.status}>Loading chatrooms...</p>
          ) : chatrooms.length === 0 ? (
            <p className={styles.status}>No chatrooms available.</p>
          ) : (
            <div className={styles.grid}>
              {chatrooms.map(room => (
                <div className={styles.card} key={room.id}>
                  <h3>{room.name}</h3>
                  <p>{room.description}</p>
                  <button onClick={() => setSelectedChatroom(room.id)}>Join Chatroom</button>
                </div>
              ))}
            </div>
          )}

          {selectedChatroom && (
            <aside className={styles.chatroomPane}>
              <ChatroomPanel
                roomId={selectedChatroom}
                onClose={() => setSelectedChatroom(null)}
              />
            </aside>
          )}
        </div>
      </div>
    </Layout>
  );
};

export default Chatrooms;
