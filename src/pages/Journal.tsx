import React, { useEffect, useState } from 'react';
import { collection, getDocs, query, orderBy, addDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../firebase';
import Layout from '../components/Layout';
import Calendar from 'react-calendar';
import 'react-calendar/dist/Calendar.css';
import JournalEntryCard from '../components/JournalEntryCard';
import styles from '../styles/Journal.module.scss';

const Journal = () => {
  const [entries, setEntries] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());

  useEffect(() => {
    const fetchJournalEntries = async () => {
      const user = auth.currentUser;
      if (user) {
        const journalQuery = query(
          collection(db, 'users', user.uid, 'journal'),
          orderBy('createdAt', 'desc')
        );
        const snapshot = await getDocs(journalQuery);
        const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setEntries(docs);
      }
      setLoading(false);
    };

    fetchJournalEntries();
  }, []);

  const handleAddEntry = async () => {
    const user = auth.currentUser;
    if (user && newTitle.trim() && newContent.trim()) {
      await addDoc(collection(db, 'users', user.uid, 'journal'), {
        title: newTitle,
        content: newContent,
        createdAt: serverTimestamp(),
      });
      setNewTitle('');
      setNewContent('');
      setShowModal(false);
      window.location.reload(); // Quick refresh after adding
    }
  };

  const filterEntriesByDate = (date: Date) => {
    return entries.filter(entry => {
      const entryDate = new Date(entry.createdAt.seconds * 1000);
      return entryDate.toDateString() === date.toDateString();
    });
  };

  const tileClassName = ({ date, view }: { date: Date; view: string }) => {
    if (view === 'month') {
      const matchingEntries = filterEntriesByDate(date);
      if (matchingEntries.length > 0) {
        return styles.hasEntry;
      }
    }
    return null;
  };

  return (
    <Layout>
      <div className={styles.journalPage}>
        <h1>My Journal</h1>
        <p>Write and reflect on your personal journey.</p>

        <div className={styles.calendarContainer}>
          <Calendar
            onChange={(date) => {
              if (date instanceof Date) {
                setSelectedDate(date);
              }
            }}
            value={selectedDate}
            tileClassName={tileClassName}
          />
        </div>

        {/* Floating + Button */}
        <button className={styles.newEntryButton} onClick={() => setShowModal(true)}>
          +
        </button>

        {loading ? (
          <p className={styles.status}>Loading entries...</p>
        ) : entries.length === 0 ? (
          <p className={styles.status}>No journal entries yet.</p>
        ) : (
          <div className={styles.grid}>
            {filterEntriesByDate(selectedDate).length > 0 ? (
              filterEntriesByDate(selectedDate).map(entry => (
                <JournalEntryCard key={entry.id} entry={entry} />
              ))
            ) : (
              <p className={styles.status}>No entries for this date.</p>
            )}
          </div>
        )}

        {showModal && (
          <div className={styles.modalOverlay}>
            <div className={styles.modalContent}>
              <h2>New Journal Entry</h2>
              <input
                type="text"
                placeholder="Title"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
              />
              <textarea
                placeholder="Write your thoughts..."
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
              />
              <button onClick={handleAddEntry}>Save</button>
              <button onClick={() => setShowModal(false)}>Cancel</button>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
};

export default Journal;
