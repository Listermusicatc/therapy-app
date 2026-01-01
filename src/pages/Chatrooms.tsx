import React, { useEffect, useState, useRef } from 'react';
import { 
  collection, 
  addDoc, 
  onSnapshot, 
  orderBy, 
  query, 
  Timestamp, 
  doc, 
  getDoc,
  updateDoc,
  increment,
  limit,
  where,
  getDocs
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import styles from '../styles/Chatrooms.module.scss';

interface Chatroom {
  id: string;
  name: string;
  description: string;
  icon: string;
  memberCount: number;
  topic: string;
  color: string;
  lastActivity?: Date;
}

interface Message {
  id: string;
  text: string;
  sender: string;
  senderName?: string;
  timestamp: any;
  reactions?: { [key: string]: number };
}

const Chatrooms = () => {
  const [activeRoom, setActiveRoom] = useState<string | null>(null);
  const [chatrooms, setChatrooms] = useState<Chatroom[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterTopic, setFilterTopic] = useState<string>('all');
  const [userName, setUserName] = useState('');
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Load chatrooms
  useEffect(() => {
    const q = collection(db, 'chatrooms');
    const unsub = onSnapshot(q, snapshot => {
      const rooms = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Chatroom[];
      setChatrooms(rooms.sort((a, b) => (b.memberCount || 0) - (a.memberCount || 0)));
    });
    return () => unsub();
  }, []);

  // Get user name
  useEffect(() => {
    const user = auth.currentUser;
    if (user) {
      const email = user.email || 'Anonymous';
      setUserName(email.split('@')[0]);
    }
  }, []);

  // Load messages for active room
  useEffect(() => {
    if (!activeRoom) return;

    const q = query(
      collection(db, 'chatrooms', activeRoom, 'messages'), 
      orderBy('timestamp', 'desc'),
      limit(100)
    );
    
    const unsub = onSnapshot(q, snapshot => {
      const msgs = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Message[];
      setMessages(msgs.reverse());
      scrollToBottom();
    });

    return () => unsub();
  }, [activeRoom]);

  const joinRoom = async (roomId: string) => {
    setActiveRoom(roomId);
    // Increment member count
    const roomRef = doc(db, 'chatrooms', roomId);
    await updateDoc(roomRef, {
      memberCount: increment(1),
      lastActivity: Timestamp.now()
    });
  };

  const leaveRoom = async () => {
    if (activeRoom) {
      const roomRef = doc(db, 'chatrooms', activeRoom);
      await updateDoc(roomRef, {
        memberCount: increment(-1)
      });
    }
    setActiveRoom(null);
    setMessages([]);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || !activeRoom) return;

    const user = auth.currentUser;
    await addDoc(collection(db, 'chatrooms', activeRoom, 'messages'), {
      text,
      sender: user?.email || 'Anonymous',
      senderName: userName,
      timestamp: Timestamp.now(),
      reactions: {}
    });

    // Update last activity
    const roomRef = doc(db, 'chatrooms', activeRoom);
    await updateDoc(roomRef, {
      lastActivity: Timestamp.now()
    });

    setText('');
    scrollToBottom();
  };

  const scrollToBottom = () => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  };

  const filteredRooms = chatrooms.filter(room => {
    const matchesSearch = room.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         room.description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesTopic = filterTopic === 'all' || room.topic === filterTopic;
    return matchesSearch && matchesTopic;
  });

  const topics = ['all', 'support', 'wellness', 'community', 'academic'];

  const activeRoomData = chatrooms.find(r => r.id === activeRoom);

  return (
    <div className={styles.chatroomsPage}>
      {!activeRoom ? (
        <div className={styles.container}>
          <div className={styles.header}>
            <h1>💬 Community Spaces</h1>
            <p>Join discussions, share experiences, and connect with others</p>
          </div>

          <div className={styles.controls}>
            <input
              type="text"
              placeholder="🔍 Search communities..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className={styles.searchInput}
            />
            
            <div className={styles.topicFilters}>
              {topics.map(topic => (
                <button
                  key={topic}
                  className={`${styles.topicBtn} ${filterTopic === topic ? styles.active : ''}`}
                  onClick={() => setFilterTopic(topic)}
                >
                  {topic === 'all' ? '🌐 All' : topic.charAt(0).toUpperCase() + topic.slice(1)}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.roomGrid}>
            {filteredRooms.map(room => (
              <div
                key={room.id}
                className={styles.roomCard}
                onClick={() => joinRoom(room.id)}
                style={{ borderLeft: `4px solid ${room.color}` }}
              >
                <div className={styles.roomIcon}>{room.icon}</div>
                <div className={styles.roomInfo}>
                  <h3>{room.name}</h3>
                  <p>{room.description}</p>
                  <div className={styles.roomMeta}>
                    <span className={styles.members}>
                      👥 {room.memberCount || 0} online
                    </span>
                    <span className={styles.topic}>#{room.topic}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {filteredRooms.length === 0 && (
            <div className={styles.emptyState}>
              <p>No communities found matching your search</p>
            </div>
          )}
        </div>
      ) : (
        <div className={styles.chatView}>
          <div className={styles.chatHeader}>
            <button onClick={leaveRoom} className={styles.backBtn}>← Back</button>
            <div className={styles.roomTitle}>
              <span className={styles.roomIconSmall}>{activeRoomData?.icon}</span>
              <div>
                <h2>{activeRoomData?.name}</h2>
                <span className={styles.onlineCount}>
                  👥 {activeRoomData?.memberCount || 0} members online
                </span>
              </div>
            </div>
          </div>

          <div className={styles.messagesContainer}>
            {messages.map((msg) => (
              <div 
                key={msg.id} 
                className={`${styles.message} ${msg.sender === auth.currentUser?.email ? styles.own : ''}`}
              >
                <div className={styles.messageAvatar}>
                  {msg.senderName ? msg.senderName[0].toUpperCase() : '?'}
                </div>
                <div className={styles.messageContent}>
                  <div className={styles.messageMeta}>
                    <span className={styles.senderName}>{msg.senderName || 'Anonymous'}</span>
                    <span className={styles.timestamp}>
                      {msg.timestamp?.toDate?.()?.toLocaleTimeString([], { 
                        hour: '2-digit', 
                        minute: '2-digit' 
                      })}
                    </span>
                  </div>
                  <p className={styles.messageText}>{msg.text}</p>
                </div>
              </div>
            ))}
            <div ref={messagesEndRef}></div>
          </div>

          <form onSubmit={handleSend} className={styles.inputForm}>
            <input
              type="text"
              placeholder={`Message ${activeRoomData?.name}...`}
              value={text}
              onChange={(e) => setText(e.target.value)}
              autoFocus
            />
            <button type="submit" disabled={!text.trim()}>
              Send
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

export default Chatrooms;
