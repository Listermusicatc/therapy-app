import React, { useEffect, useState } from 'react';
import { collection, addDoc, query, orderBy, onSnapshot, Timestamp } from 'firebase/firestore';
import { db } from '../firebase';
import styles from '../styles/ChatroomPanel.module.scss';

interface ChatroomPanelProps {
  roomId: string;
  onClose: () => void;
}

const ChatroomPanel: React.FC<ChatroomPanelProps> = ({ roomId, onClose }) => {
  const [messages, setMessages] = useState<any[]>([]);
  const [text, setText] = useState('');

  useEffect(() => {
    const q = query(
      collection(db, 'chatrooms', roomId, 'messages'),
      orderBy('timestamp', 'asc')
    );
    const unsub = onSnapshot(q, snapshot => {
      setMessages(snapshot.docs.map(doc => doc.data()));
    });

    return () => unsub();
  }, [roomId]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;

    await addDoc(collection(db, 'chatrooms', roomId, 'messages'), {
      text,
      sender: 'Anonymous',
      timestamp: Timestamp.now(),
    });
    setText('');
  };

  return (
    <div className={styles.chatroom}>
      <div className={styles.header}>
        <h3>💬 Chatroom</h3>
        <button onClick={onClose}>×</button>
      </div>
      <div className={styles.messages}>
        {messages.map((msg, i) => (
          <div key={i} className={styles.message}>
            <strong>{msg.sender}:</strong> {msg.text}
          </div>
        ))}
      </div>
      <form onSubmit={handleSend} className={styles.inputArea}>
        <input
          value={text}
          onChange={e => setText(e.target.value)}
          placeholder="Type a message..."
        />
        <button type="submit">Send</button>
      </form>
    </div>
  );
};

export default ChatroomPanel;
