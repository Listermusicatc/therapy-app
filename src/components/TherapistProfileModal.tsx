import React, { useEffect, useState } from 'react';
import { db, auth } from '../firebase';
import { collection, addDoc, getDocs, serverTimestamp } from 'firebase/firestore';
import styles from '../styles/TherapistProfileModal.module.scss';
import { useNavigate } from 'react-router-dom';

const TherapistProfileModal = ({ therapist, onClose }: { therapist: any, onClose: () => void }) => {
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const [allRatings, setAllRatings] = useState<any[]>([]);
  const [loadingRatings, setLoadingRatings] = useState(true);
  const navigate  = useNavigate();

  useEffect(() => {
    const fetchRatings = async () => {
      const ratingsSnapshot = await getDocs(collection(db, 'therapists', therapist.id, 'ratings'));
      const ratings = ratingsSnapshot.docs.map(doc => doc.data());
      setAllRatings(ratings);
      setLoadingRatings(false);
    };
    fetchRatings();
  }, [therapist.id]);

  const handleRatingSubmit = async () => {
    const user = auth.currentUser;
    if (!user) {
      alert('You must be logged in to rate.');
      return;
    }
    if (stars < 1) {
      alert('Please select a star rating.');
      return;
    }

    await addDoc(collection(db, 'therapists', therapist.id, 'ratings'), {
      stars,
      comment,
      userId: user.uid,
      timestamp: serverTimestamp(),
    });

    setStars(0);
    setComment('');
    alert('Thank you for your feedback!');
  };

  const averageRating = allRatings.length
    ? (allRatings.reduce((acc, r) => acc + r.stars, 0) / allRatings.length).toFixed(1)
    : 'No ratings yet';

  const handleBooking = () => {
    navigate(`/book/${therapist.id}`); // Navigate to the booking page
  };

  return (
    <div className={styles.modalOverlay}>
      <div className={styles.modalContent}>
        <button className={styles.closeButton} onClick={onClose}>×</button>
        <h2>{therapist.name}</h2>
        <p><strong>Specialization:</strong> {therapist.specialization}</p>
        <p><strong>Experience:</strong> {therapist.experience} years</p>
        <p><strong>About:</strong> {therapist.bio}</p>
        <p><strong>Languages:</strong> {therapist.languages?.join(', ')}</p>
        <p><strong>Certifications:</strong> {therapist.certifications?.join(', ')}</p>

        <div className={styles.ratingsSection}>
          <h3>⭐ Average Rating: {averageRating}</h3>
          {!loadingRatings && allRatings.length > 0 && (
            <p>{allRatings.length} review(s)</p>
          )}

          <div className={styles.starSelector}>
            {[1, 2, 3, 4, 5].map((num) => (
              <span
                key={num}
                className={stars >= num ? styles.filledStar : styles.emptyStar}
                onClick={() => setStars(num)}
              >
                ★
              </span>
            ))}
          </div>

          <textarea
            placeholder="Write a review (optional)..."
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />

          <button onClick={handleRatingSubmit}>Submit Rating</button>
        </div>

        {/* Booking Button */}
        <button className={styles.bookingButton} onClick={handleBooking}>
          🛒 Book a Session
        </button>
      </div>
    </div>
  );
};

export default TherapistProfileModal;
