import React, { useEffect, useState } from 'react';
import { collection, addDoc, query, orderBy, onSnapshot, Timestamp } from 'firebase/firestore';
import { auth, db } from '../firebase';
import styles from '../styles/ChatroomPanel.module.scss';

interface ChatroomPanelProps {
  roomId: string;
  onClose: () => void;
}

const ChatroomPanel: React.FC<ChatroomPanelProps> = ({ roomId, onClose }) => {
  const [messages, setMessages] = useState<any[]>([]);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [userName, setUserName] = useState('');

  // Get current user name
  useEffect(() => {
    const user = auth.currentUser;
    if (user) {
      const email = user.email || 'Anonymous';
      setUserName(email.split('@')[0]);
    }
  }, []);

  useEffect(() => {
    const q = query(
      collection(db, 'chatrooms', roomId, 'messages'),
      orderBy('timestamp', 'asc')
    );
    const unsub = onSnapshot(q, snapshot => {
      setMessages(snapshot.docs.map(doc => doc.data()));
      setError(null);
    }, (error) => {
      console.error('Error loading messages:', error);
      setError('Failed to load messages');
    });

    return () => unsub();
  }, [roomId]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;

    // Input validation
    const sanitizedText = text.trim().substring(0, 500);

    try {
      const user = auth.currentUser;
      if (!user?.email) {
        setError('You must be logged in.');
        return;
      }

      await addDoc(collection(db, 'chatrooms', roomId, 'messages'), {
        text: sanitizedText,
        sender: user.email,
        senderName: userName,
        timestamp: Timestamp.now(),
      });
      setText('');
      setError(null);
    } catch (err) {
      console.error('Error sending message:', err);
      setError('Failed to send message');
    }
  };

  return (
    <div className={styles.chatroom}>
      <div className={styles.header}>
        <h3>💬 Chatroom</h3>
        <button onClick={onClose}>×</button>
      </div>
      {error && (
        <div style={{
          padding: '0.5rem',
          background: '#fee2e2',
          color: '#991b1b',
          fontSize: '0.85rem',
          textAlign: 'center',
          borderBottom: '1px solid #fecaca'
        }}>
          ⚠️ {error}
        </div>
      )}
      <div className={styles.messages}>
        {messages.map((msg, i) => (
          <div key={i} className={styles.message}>
            <strong>{msg.senderName || msg.sender || 'Anonymous'}:</strong> {msg.text}
          </div>
        ))}
      </div>
      <form onSubmit={handleSend} className={styles.inputArea}>
        <input
          value={text}
          onChange={e => setText(e.target.value)}
          placeholder="Type a message..."
        />
        <button type="submit" disabled={!text.trim()}>Send</button>
      </form>
    </div>
  );
};

export default ChatroomPanel;
