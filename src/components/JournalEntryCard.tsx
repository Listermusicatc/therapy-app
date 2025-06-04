import React, { useState } from 'react';
import styles from '../styles/JournalEntryCard.module.scss';

interface JournalEntryCardProps {
  entry: {
    id: string;
    title: string;
    content: string;
    createdAt: { seconds: number; nanoseconds: number };
  };
}

const JournalEntryCard: React.FC<JournalEntryCardProps> = ({ entry }) => {
  const date = new Date(entry.createdAt.seconds * 1000);
  const [showFull, setShowFull] = useState(false);

  return (
    <>
      <div className={styles.card} onClick={() => setShowFull(true)}>
        <h3>{entry.title}</h3>
        <p className={styles.date}>{date.toLocaleDateString()}</p>
        <p className={styles.content}>{entry.content.length > 100 ? entry.content.substring(0, 100) + '...' : entry.content}</p>
      </div>

      {showFull && (
        <div className={styles.modalOverlay}>
          <div className={styles.modalContent}>
            <h2>{entry.title}</h2>
            <p className={styles.date}>{date.toLocaleDateString()}</p>
            <p className={styles.fullContent}>{entry.content}</p>
            <button onClick={() => setShowFull(false)}>Close</button>
          </div>
        </div>
      )}
    </>
  );
};

export default JournalEntryCard;
