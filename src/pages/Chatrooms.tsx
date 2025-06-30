import React, { useEffect, useState, useRef } from 'react';
import { collection, addDoc, onSnapshot, orderBy, query, Timestamp } from 'firebase/firestore';
import { auth, db } from '../firebase';
import Layout from '../components/Layout';
import styles from '../styles/Chatrooms.module.scss';

const Chatrooms = () => {
  const [joined, setJoined] = useState(false);
  const [messages, setMessages] = useState<any[]>([]);
  const [text, setText] = useState('');
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!joined) return;

    const q = query(collection(db, 'chatrooms', 'general', 'messages'), orderBy('timestamp', 'asc'));
    const unsub = onSnapshot(q, snapshot => {
      const msgs = snapshot.docs.map(doc => doc.data());
      setMessages(msgs);
      scrollToBottom();
    });

    return () => unsub();
  }, [joined]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;

    const user = auth.currentUser;
    await addDoc(collection(db, 'chatrooms', 'general', 'messages'), {
      text,
      sender: user?.email || 'Anonymous',
      timestamp: Timestamp.now(),
    });

    setText('');
    scrollToBottom();
  };

  const scrollToBottom = () => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  };

  return (
    <Layout>
      <div className={styles.chatroomsPage}>
        {!joined ? (
          <div className={styles.roomList}>
            <div
              className={styles.roomCard}
              onClick={() => setJoined(true)}
            >
              <h3>💬 General Chatroom</h3>
              <p>Connect with the community in real-time</p>
            </div>
          </div>
        ) : (
          <div className={styles.chatPanel}>
            <div className={styles.header}>
              <h2>💬 General Chatroom</h2>
              <button onClick={() => setJoined(false)}>Leave</button>
            </div>

            <div className={styles.messages}>
              {messages.map((msg, i) => (
                <div key={i} className={styles.message}>
                  <strong>{msg.sender}:</strong> {msg.text}
                </div>
              ))}
              <div ref={messagesEndRef}></div>
            </div>

            <form onSubmit={handleSend} className={styles.inputForm}>
              <input
                type="text"
                placeholder="Type your message... 😊"
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              <button type="submit">Send</button>
            </form>
          </div>
        )}
      </div>
    </Layout>
  );
};

export default Chatrooms;
