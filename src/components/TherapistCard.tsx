import React, { useMemo } from 'react';
import styles from '../styles/TherapistCard.module.scss';

type AvailabilityStatus = 'available' | 'limited' | 'busy' | 'unavailable' | 'default';

interface TherapistCardProps {
  therapist: {
    id: string;
    name: string;
    specialization?: string;
    bio?: string;
    avatar?: string;
    rating?: number;        // 0..5
    reviewCount?: number;
    // Optional (future-proof): if you store it later
    sessionDuration?: number; // minutes (e.g., 30, 45, 60)
  };
  availabilityStatus?: AvailabilityStatus | string;
  onClick: () => void;
}

const TherapistCard: React.FC<TherapistCardProps> = ({ therapist, availabilityStatus, onClick }) => {
  const status = (availabilityStatus || 'default') as AvailabilityStatus;

  const availability = useMemo(() => {
    switch (status) {
      case 'available':
        return { text: 'Available', icon: '🟢' };
      case 'limited':
        return { text: 'Limited', icon: '🟡' };
      case 'busy':
        return { text: 'Busy', icon: '🔴' };
      case 'unavailable':
        return { text: 'Unavailable', icon: '⚫' };
      default:
        return { text: 'Check', icon: '🔵' };
    }
  }, [status]);

  const nextAvailableLabel = useMemo(() => {
    switch (status) {
      case 'available':
        return 'Today';
      case 'limited':
        return 'Today / Tomorrow';
      case 'busy':
        return 'Later today';
      case 'unavailable':
        return 'Not set';
      default:
        return 'Tap to check';
    }
  }, [status]);

  const sessionLabel = useMemo(() => {
    if (therapist.sessionDuration && therapist.sessionDuration > 0) {
      return `${therapist.sessionDuration} min sessions`;
    }
    return '30–60 min sessions';
  }, [therapist.sessionDuration]);

  const roundedStars = Math.round(therapist.rating ?? 0);
  const hasRating = (therapist.reviewCount ?? 0) > 0;

  const renderStars = (count: number) =>
    Array.from({ length: 5 }, (_, i) => (
      <span key={i} className={i < count ? styles.starFilled : styles.starEmpty} aria-hidden="true">
        ★
      </span>
    ));

  return (
    <div
      className={styles.card}
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') onClick();
      }}
      aria-label={`Open ${therapist.name}'s profile`}
    >
      <div className={styles.cardHeader}>
        <img
          src={therapist.avatar || 'https://via.placeholder.com/100'}
          alt={therapist.name}
          className={styles.avatar}
          loading="lazy"
        />

        <div className={`${styles.availabilityBadge} ${styles[status]}`}>
          <span className={styles.statusIcon}>{availability.icon}</span>
          <span className={styles.statusText}>{availability.text}</span>
        </div>
      </div>

      <div className={styles.cardContent}>
        <h3 className={styles.name}>{therapist.name}</h3>

        {therapist.specialization ? (
          <p className={styles.specialization}>{therapist.specialization}</p>
        ) : (
          <p className={styles.specializationMuted}>Therapist</p>
        )}

        <div className={styles.rating}>
          <div className={styles.stars}>{renderStars(roundedStars)}</div>
          {hasRating ? (
            <span className={styles.ratingText}>
              {(therapist.rating ?? 0).toFixed(1)} ({therapist.reviewCount || 0} reviews)
            </span>
          ) : (
            <span className={styles.ratingTextMuted}>No reviews yet</span>
          )}
        </div>

        <div className={styles.quickInfo}>
          <div className={styles.infoItem}>
            <span className={styles.infoIcon}>📅</span>
            <span>
              Next Available: <strong>{nextAvailableLabel}</strong>
            </span>
          </div>

          <div className={styles.infoItem}>
            <span className={styles.infoIcon}>⏰</span>
            <span>{sessionLabel}</span>
          </div>
        </div>
      </div>

      <button
        type="button"
        className={styles.bookBtn}
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
      >
        View Profile & Book
      </button>
    </div>
  );
};

export default TherapistCard;
