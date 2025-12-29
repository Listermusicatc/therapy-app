import React, { useState } from 'react';
import styles from '../styles/TherapistRating.module.scss';

interface TherapistRatingProps {
  therapistId: string;
  onRatingSubmit?: (rating: number, review: string) => void;
}

const TherapistRating: React.FC<TherapistRatingProps> = ({ therapistId, onRatingSubmit }) => {
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [review, setReview] = useState('');
  const [showForm, setShowForm] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (rating > 0 && onRatingSubmit) {
      onRatingSubmit(rating, review);
      setShowForm(false);
      setRating(0);
      setReview('');
    }
  };

  return (
    <div className={styles.ratingContainer}>
      {!showForm ? (
        <button
          className={styles.rateBtn}
          onClick={() => setShowForm(true)}
        >
          ⭐ Rate & Review
        </button>
      ) : (
        <form onSubmit={handleSubmit} className={styles.ratingForm}>
          <h4>Rate your therapist</h4>

          <div className={styles.stars}>
            {[1, 2, 3, 4, 5].map((star) => (
              <span
                key={star}
                className={`${styles.star} ${
                  star <= (hoverRating || rating) ? styles.active : ''
                }`}
                onClick={() => setRating(star)}
                onMouseEnter={() => setHoverRating(star)}
                onMouseLeave={() => setHoverRating(0)}
              >
                ★
              </span>
            ))}
          </div>

          <textarea
            placeholder="Share your experience (optional)"
            value={review}
            onChange={(e) => setReview(e.target.value)}
            className={styles.reviewInput}
            rows={3}
          />

          <div className={styles.formActions}>
            <button type="submit" disabled={rating === 0} className={styles.submitBtn}>
              Submit Review
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className={styles.cancelBtn}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
};

export default TherapistRating;