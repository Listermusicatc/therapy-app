import React from 'react';
import styles from '../styles/TherapistCard.module.scss';

interface TherapistCardProps {
  therapist: {
    id: string;
    name: string;
    specialties: string[];
    avatar?: string;
    bio?: string;
    available?: boolean;
  };
  onClick: () => void; // ✅ Moved outside therapist
}

const TherapistCard: React.FC<TherapistCardProps> = ({ therapist, onClick }) => {
  return (
    <div className={styles.card} onClick={onClick}>
      <img
        src={therapist.avatar || 'https://via.placeholder.com/100'}
        alt={therapist.name}
        className={styles.avatar}
      />
      <h3>{therapist.name}</h3>
      <p className={styles.specialties}>{therapist.specialties.join(', ')}</p>
      {therapist.bio && <p className={styles.bio}>{therapist.bio}</p>}
      <span
        className={
          therapist.available ? styles.available : styles.unavailable
        }
      >
        {therapist.available ? 'Available for Sessions' : 'Currently Unavailable'}
      </span>
      <button className={styles.button}>Request Session</button>
    </div>
  );
};

export default TherapistCard;
