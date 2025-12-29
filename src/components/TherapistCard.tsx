import React from 'react';
import styles from '../styles/TherapistCard.module.scss';

interface TherapistCardProps {
  therapist: {
    id: string;
    name: string;
    specialization?: string;
    bio?: string;
    avatar?: string;
    rating?: number;
    reviewCount?: number;
  };
  onClick: () => void;
}

const TherapistCard: React.FC<TherapistCardProps> = ({ therapist, onClick }) => {
  const renderStars = (rating: number) => {
    return Array.from({ length: 5 }, (_, i) => (
      <span key={i} className={i < rating ? styles.starFilled : styles.starEmpty}>
        ★
      </span>
    ));
  };

  return (
    <div className={styles.card} onClick={onClick}>
      <img
        src={therapist.avatar || 'https://via.placeholder.com/100'}
        alt={therapist.name}
        className={styles.avatar}
      />
      <h3>{therapist.name}</h3>
      <p className={styles.specialization}>{therapist.specialization}</p>

      {therapist.rating && (
        <div className={styles.rating}>
          <div className={styles.stars}>
            {renderStars(Math.round(therapist.rating))}
          </div>
          <span className={styles.ratingText}>
            {therapist.rating.toFixed(1)} ({therapist.reviewCount || 0} reviews)
          </span>
        </div>
      )}

      <button className={styles.bookBtn}>Book Now</button>
    </div>
  );
};

export default TherapistCard;
