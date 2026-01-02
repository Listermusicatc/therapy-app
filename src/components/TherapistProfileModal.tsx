import React, { useEffect, useState } from 'react';
import { db, auth } from '../firebase';
import { collection, getDocs, addDoc, serverTimestamp, query, where } from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import TherapistRating from './TherapistRating';
import styles from '../styles/TherapistProfileModal.module.scss';

const TherapistProfileModal = ({ therapist, onClose }: { therapist: any, onClose: () => void }) => {
  const [ratings, setRatings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [nextAvailableSlots, setNextAvailableSlots] = useState<any[]>([]);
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

  useEffect(() => {
    const fetchNextAvailableSlots = async () => {
      // First check if therapist has any availability configured
      if (!therapist.availability || Object.keys(therapist.availability).length === 0) {
        setNextAvailableSlots([]);
        return;
      }

      // Check if therapist has any actual time slots configured
      const hasAnyConfiguredSlots = Object.values(therapist.availability).some((daySlots: any) =>
        Array.isArray(daySlots) && daySlots.length > 0
      );

      if (!hasAnyConfiguredSlots) {
        setNextAvailableSlots([]);
        return;
      }

      const slots = [];
      const today = new Date();

      // Check next 7 days for availability
      for (let i = 0; i < 7; i++) {
        const checkDate = new Date(today);
        checkDate.setDate(today.getDate() + i);

        const dayName = checkDate.toLocaleDateString('en-US', { weekday: 'long' });
        const daySlots = therapist.availability[dayName] || [];

        if (daySlots.length > 0) {
          // Check existing appointments for this date
          const dateStr = checkDate.toISOString().split('T')[0];
          const appointmentsQuery = query(
            collection(db, 'appointments'),
            where('therapistId', '==', therapist.id),
            where('date', '==', dateStr),
            where('status', 'in', ['confirmed', 'pending'])
          );

          const appointmentsSnap = await getDocs(appointmentsQuery);
          const bookedTimes = appointmentsSnap.docs.map(doc => doc.data().time);

          // Filter available slots
          const availableSlots = daySlots.flatMap((slot: any) => {
            if (!slot.start || !slot.end) return [];

            const [startHour, startMin] = slot.start.split(':').map(Number);
            const [endHour, endMin] = slot.end.split(':').map(Number);

            const slotTimes = [];
            let currentHour = startHour;
            let currentMin = startMin;

            while (currentHour < endHour || (currentHour === endHour && currentMin < endMin)) {
              const timeStr = `${currentHour.toString().padStart(2, '0')}:${currentMin.toString().padStart(2, '0')}`;
              if (!bookedTimes.includes(timeStr)) {
                slotTimes.push(timeStr);
              }

              currentMin += 30;
              if (currentMin >= 60) {
                currentMin = 0;
                currentHour++;
              }
            }

            return slotTimes.slice(0, 3); // Show only first 3 available slots per day
          });

          if (availableSlots.length > 0) {
            slots.push({
              date: checkDate,
              dayName: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : dayName,
              slots: availableSlots
            });
          }
        }

        if (slots.length >= 3) break; // Show only next 3 available days
      }

      setNextAvailableSlots(slots);
    };

    fetchNextAvailableSlots();
  }, [therapist.id, therapist.availability]);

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

        <div className={styles.profileHeader}>
          <img
            src={therapist.avatar || 'https://via.placeholder.com/150'}
            alt={therapist.name}
            className={styles.avatar}
          />
          <div className={styles.headerInfo}>
            <h2>{therapist.name}</h2>
            <p className={styles.specialization}>{therapist.specialization}</p>
            <div className={styles.rating}>
              <span className={styles.stars}>
                {'⭐'.repeat(Math.round(parseFloat(averageRating) || 0))}
              </span>
              <span>{averageRating} ({ratings.length} reviews)</span>
            </div>
          </div>
        </div>

        <div className={styles.profileContent}>
          <div className={styles.bioSection}>
            <h3>About</h3>
            <p>{therapist.bio}</p>
          </div>

          <div className={styles.availabilitySection}>
            <h3>📅 Next Available Times</h3>
            {nextAvailableSlots.length > 0 ? (
              <div className={styles.availabilityGrid}>
                {nextAvailableSlots.map((day, index) => (
                  <div key={index} className={styles.daySlots}>
                    <h4>{day.dayName}</h4>
                    <div className={styles.slots}>
                      {day.slots.slice(0, 4).map((slot: string, slotIndex: number) => (
                        <span key={slotIndex} className={styles.timeSlot}>
                          {slot}
                        </span>
                      ))}
                      {day.slots.length > 4 && (
                        <span className={styles.moreSlots}>+{day.slots.length - 4} more</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : !therapist.availability || Object.keys(therapist.availability).length === 0 ? (
              <p className={styles.noAvailability}>⚠️ This therapist hasn't set up their availability yet. Please check back later or contact them directly.</p>
            ) : (
              <p className={styles.noAvailability}>📅 No available slots in the next 7 days. All times are currently booked.</p>
            )}
          </div>

          <div className={styles.sessionInfo}>
            <h3>💼 Session Details</h3>
            <div className={styles.sessionDetails}>
              <div className={styles.detail}>
                <span className={styles.detailIcon}>⏱️</span>
                <span>50-minute sessions</span>
              </div>
              <div className={styles.detail}>
                <span className={styles.detailIcon}>💰</span>
                <span>$120 per session</span>
              </div>
              <div className={styles.detail}>
                <span className={styles.detailIcon}>📍</span>
                <span>Virtual sessions available</span>
              </div>
            </div>
          </div>
        </div>

        <div className={styles.actions}>
          <button
            className={styles.bookBtn}
            onClick={() => navigate(`/booking/${therapist.id}`)}
            disabled={nextAvailableSlots.length === 0}
          >
            {nextAvailableSlots.length > 0 ? '📅 Book Appointment' : '📋 Join Waitlist'}
          </button>

          <div className={styles.secondaryActions}>
            <button className={styles.messageBtn}>
              💬 Send Message
            </button>
            <button className={styles.favoriteBtn}>
              ❤️ Save to Favorites
            </button>
          </div>
        </div>

        <div className={styles.reviewsSection}>
          <h3>Reviews & Ratings</h3>
          {!loading && ratings.length > 0 && <p>Based on {ratings.length} reviews.</p>}

          <TherapistRating
            therapistId={therapist.id}
            onRatingSubmit={handleRatingSubmit}
          />

          {ratings.length > 0 && (
            <div className={styles.recentReviews}>
              <h4>Recent Reviews</h4>
              {ratings.slice(0, 3).map((review, index) => (
                <div key={index} className={styles.review}>
                  <div className={styles.reviewHeader}>
                    <span className={styles.reviewStars}>
                      {'⭐'.repeat(review.rating || 0)}
                    </span>
                    <span className={styles.reviewDate}>
                      {review.createdAt?.toDate?.()?.toLocaleDateString() || 'Recent'}
                    </span>
                  </div>
                  <p className={styles.reviewText}>{review.review}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default TherapistProfileModal;
