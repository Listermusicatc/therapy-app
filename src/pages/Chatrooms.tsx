import React, { useEffect, useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import Layout from '../components/Layout';
import styles from '../styles/Chatrooms.module.scss';

const Chatrooms = () => {
  const [chatrooms, setChatrooms] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchChatrooms = async () => {
      const snapshot = await getDocs(collection(db, 'chatrooms'));
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setChatrooms(docs);
      setLoading(false);
    };
    fetchChatrooms();
  }, []);

  return (
    <Layout>
      <div className={styles.chatroomsPage}>
        <h1>Available Chatrooms</h1>
        <p>Join conversations on different topics.</p>

        {loading ? (
          <p className={styles.status}>Loading chatrooms...</p>
        ) : chatrooms.length === 0 ? (
          <p className={styles.status}>No chatrooms available.</p>
        ) : (
          <div className={styles.grid}>
            {chatrooms.map((room) => (
              <div key={room.id} className={styles.chatroomCard}>
                <h2>{room.name}</h2>
                <p>{room.description || 'No description'}</p>
                <button>Join Chatroom</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
};

export default Chatrooms;
