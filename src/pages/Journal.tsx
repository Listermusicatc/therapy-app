import React, { useEffect, useState } from 'react';
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  getDocs,
  serverTimestamp,
  orderBy
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import Layout from '../components/Layout';
import styles from '../styles/Journal.module.scss';

const Journal = () => {
  const [entries, setEntries] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingEntry, setEditingEntry] = useState<any | null>(null);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [mood, setMood] = useState('');

  useEffect(() => {
    const fetchEntries = async () => {
      const user = auth.currentUser;
      if (!user) return;

      const q = collection(db, 'users', user.uid, 'journal');
      const snapshot = await getDocs(q);
     const docs = snapshot.docs
  .map(doc => {
    const data = doc.data();
    return {
      id: doc.id,
      title: data.title || '',
      content: data.content || '',
      mood: data.mood || '',
      createdAt: data.createdAt || { seconds: 0 }, // 👈 fallback
    };
  })
  .sort((a, b) => b.createdAt.seconds - a.createdAt.seconds);


      setEntries(docs);
      setLoading(false);
    };

    fetchEntries();
  }, []);

  const handleSave = async () => {
    const user = auth.currentUser;
    if (!user || !title.trim() || !content.trim()) return;

    if (editingEntry) {
      const entryRef = doc(db, 'users', user.uid, 'journal', editingEntry.id);
      await updateDoc(entryRef, {
        title,
        content,
        mood,
      });
      setEntries(prev =>
        prev.map(e => (e.id === editingEntry.id ? { ...e, title, content, mood } : e))
      );
    } else {
      const newDoc = await addDoc(collection(db, 'users', user.uid, 'journal'), {
        title,
        content,
        mood,
        createdAt: serverTimestamp(),
      });
      setEntries([{ id: newDoc.id, title, content, mood, createdAt: { seconds: Date.now() / 1000 } }, ...entries]);
    }

    resetForm();
  };

  const handleDelete = async (entryId: string) => {
    if (!window.confirm('Are you sure you want to delete this entry?')) return;
    const user = auth.currentUser;
    if (!user) return;

    await deleteDoc(doc(db, 'users', user.uid, 'journal', entryId));
    setEntries(prev => prev.filter(e => e.id !== entryId));
  };

  const resetForm = () => {
    setTitle('');
    setContent('');
    setMood('');
    setEditingEntry(null);
    setShowModal(false);
  };

  return (
    <Layout>
      <div className={styles.journalPage}>
        <div className={styles.mainContent}>
          <h1>My Journal</h1>
          <p>Write and reflect on your journey 🌱</p>
          <button className={styles.newEntryBtn} onClick={() => setShowModal(true)}>
            + New Entry
          </button>

          {loading ? (
            <p>Loading entries...</p>
          ) : entries.length === 0 ? (
            <p>No journal entries yet.</p>
          ) : (
            <div className={styles.entryList}>
              {entries.map(entry => (
                <div key={entry.id} className={styles.entryCard}>
                  <div className={styles.entryHeader}>
                    <div>
                      <span className={styles.mood}>{entry.mood}</span>
                      <h3>{entry.title}</h3>
                      <p className={styles.date}>
                        {new Date(entry.createdAt?.seconds * 1000).toLocaleDateString()}
                      </p>
                    </div>
                    <div className={styles.menu}>
                      <button onClick={() => {
                        setTitle(entry.title);
                        setContent(entry.content);
                        setMood(entry.mood);
                        setEditingEntry(entry);
                        setShowModal(true);
                      }}>✏️</button>
                      <button onClick={() => handleDelete(entry.id)}>🗑️</button>
                    </div>
                  </div>
                  <p>{entry.content}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <aside className={styles.timeline}>
          <h2>🗓️ Timeline</h2>
          <ul>
            {entries.map(entry => (
              <li key={entry.id}>
                {new Date(entry.createdAt?.seconds * 1000).toLocaleDateString()} — {entry.title}
              </li>
            ))}
          </ul>
        </aside>

        {showModal && (
          <div className={styles.modalOverlay}>
            <div className={styles.modalContent}>
              <h2>{editingEntry ? 'Edit Entry' : 'New Entry'}</h2>
              <input
                type="text"
                placeholder="Title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <textarea
                placeholder="Content"
                value={content}
                onChange={(e) => setContent(e.target.value)}
              />
              <input
                type="text"
                placeholder="Mood (e.g., 😊 Happy)"
                value={mood}
                onChange={(e) => setMood(e.target.value)}
              />

              <div className={styles.modalButtons}>
                <button onClick={handleSave}>{editingEntry ? 'Update' : 'Save'}</button>
                <button onClick={resetForm}>Cancel</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
};

export default Journal;
