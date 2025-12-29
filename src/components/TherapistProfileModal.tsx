import React, { useEffect, useState } from 'react';
import { db, auth } from '../firebase';
import { collection, getDocs, addDoc, serverTimestamp, query, where } from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import TherapistRating from './TherapistRating';
import styles from '../styles/TherapistProfileModal.module.scss';

const TherapistProfileModal = ({ therapist, onClose }: { therapist: any, onClose: () => void }) => {
  const [ratings, setRatings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchRatings = async () => {
      const reviewsQuery = query(
        collection(db, 'reviews'),
        where('therapistId', '==', therapist.id)
      );
      const snapshot = await getDocs(reviewsQuery);
      const docs = snapshot.docs.map(doc => doc.data());
      setRatings(docs);
      setLoading(false);
    };
    fetchRatings();
  }, [therapist.id]);

  const averageRating = ratings.length
    ? (ratings.reduce((acc, r) => acc + (r.rating || 0), 0) / ratings.length).toFixed(1)
    : 'No ratings yet';

  const handleRatingSubmit = async (rating: number, review: string) => {
    const user = auth.currentUser;
    if (!user) return;

    try {
      await addDoc(collection(db, 'reviews'), {
        therapistId: therapist.id,
        userId: user.uid,
        rating,
        review,
        createdAt: serverTimestamp()
      });

      // Refresh ratings
      const reviewsQuery = query(
        collection(db, 'reviews'),
        where('therapistId', '==', therapist.id)
      );
      const snapshot = await getDocs(reviewsQuery);
      const docs = snapshot.docs.map(doc => doc.data());
      setRatings(docs);
    } catch (error) {
      console.error('Error submitting review:', error);
    }
  };

  return (
    <div className={styles.modalOverlay}>
      <div className={styles.modalContent}>
        <button className={styles.closeButton} onClick={onClose}>×</button>
        <img
          src={therapist.avatar || 'https://via.placeholder.com/150'}
          alt={therapist.name}
          className={styles.avatar}
        />
        <h2>{therapist.name}</h2>
        <p><strong>Specialization:</strong> {therapist.specialization}</p>
        <p><strong>Bio:</strong> {therapist.bio}</p>
        <p><strong>Average Rating:</strong> ⭐ {averageRating}</p>
        {!loading && ratings.length > 0 && <p>Based on {ratings.length} reviews.</p>}

        <TherapistRating
          therapistId={therapist.id}
          onRatingSubmit={handleRatingSubmit}
        />

        <button
          className={styles.bookBtn}
          onClick={() => navigate(`/booking/${therapist.id}`)}
        >
          Book Now
        </button>
      </div>
    </div>
  );
};

export default TherapistProfileModal;
