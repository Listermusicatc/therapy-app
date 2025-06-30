import React from 'react';
import styles from '../styles/TherapistCard.module.scss';

interface TherapistCardProps {
  therapist: {
    id: string;
    name: string;
    specialization?: string;
    bio?: string;
    avatar?: string;
  };
  onClick: () => void;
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
      <p className={styles.specialization}>{therapist.specialization}</p>
      <button className={styles.bookBtn}>Book Now</button>
    </div>
  );
};

export default TherapistCard;
