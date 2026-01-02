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
  availabilityStatus?: string;
  onClick: () => void;
}

const TherapistCard: React.FC<TherapistCardProps> = ({ therapist, availabilityStatus, onClick }) => {
  const renderStars = (rating: number) => {
    return Array.from({ length: 5 }, (_, i) => (
      <span key={i} className={i < rating ? styles.starFilled : styles.starEmpty}>
        ★
      </span>
    ));
  };

  const getAvailabilityInfo = (status?: string) => {
    switch (status) {
      case 'available':
        return { text: 'Available', color: '#4CAF50', icon: '🟢' };
      case 'limited':
        return { text: 'Limited Availability', color: '#FF9800', icon: '🟡' };
      case 'busy':
        return { text: 'Currently Busy', color: '#F44336', icon: '🔴' };
      case 'unavailable':
        return { text: 'Unavailable', color: '#9E9E9E', icon: '⚫' };
      default:
        return { text: 'Check Availability', color: '#2196F3', icon: '🔵' };
    }
  };

  const availability = getAvailabilityInfo(availabilityStatus);

  return (
    <div className={styles.card} onClick={onClick}>
      <div className={styles.cardHeader}>
        <img
          src={therapist.avatar || 'https://via.placeholder.com/100'}
          alt={therapist.name}
          className={styles.avatar}
        />
        <div className={styles.availabilityBadge} style={{ backgroundColor: availability.color }}>
          <span className={styles.statusIcon}>{availability.icon}</span>
          <span className={styles.statusText}>{availability.text}</span>
        </div>
      </div>

      <div className={styles.cardContent}>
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

        <div className={styles.quickInfo}>
          <div className={styles.infoItem}>
            <span className={styles.infoIcon}>📅</span>
            <span>Next Available: Today</span>
          </div>
          <div className={styles.infoItem}>
            <span className={styles.infoIcon}>⏰</span>
            <span>30-60 min sessions</span>
          </div>
        </div>
      </div>

      <button className={styles.bookBtn} onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}>
        View Profile & Book
      </button>
    </div>
  );
};

export default TherapistCard;
