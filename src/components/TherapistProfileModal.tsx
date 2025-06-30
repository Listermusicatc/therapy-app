import React, { useEffect, useState } from 'react';
import { db } from '../firebase';
import { collection, getDocs } from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import styles from '../styles/TherapistProfileModal.module.scss';

const TherapistProfileModal = ({ therapist, onClose }: { therapist: any, onClose: () => void }) => {
  const [ratings, setRatings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchRatings = async () => {
      const snapshot = await getDocs(collection(db, 'therapists', therapist.id, 'ratings'));
      const docs = snapshot.docs.map(doc => doc.data());
      setRatings(docs);
      setLoading(false);
    };
    fetchRatings();
  }, [therapist.id]);

  const averageRating = ratings.length
    ? (ratings.reduce((acc, r) => acc + r.stars, 0) / ratings.length).toFixed(1)
    : 'No ratings yet';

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
