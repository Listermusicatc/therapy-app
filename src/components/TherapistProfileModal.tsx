import React, { useEffect, useMemo, useState } from 'react';
import { db, auth } from '../firebase';
import {
  collection,
  getDocs,
  addDoc,
  serverTimestamp,
  query,
  where,
} from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import TherapistRating from './TherapistRating';
import styles from '../styles/TherapistProfileModal.module.scss';

type AvailabilityRange = { start: string; end: string };
type AvailabilityMap = Record<string, Array<string> | AvailabilityRange[]>;

type Therapist = {
  id: string;
  name: string;
  specialization?: string;
  bio?: string;
  avatar?: string;
  availability?: AvailabilityMap;
};

type Review = {
  rating?: number;
  review?: string;
  createdAt?: any;
};

type DaySlots = {
  date: Date;
  dayName: string;
  slots: string[];
};

const DAY_NAMES: Record<number, string> = {
  0: 'Sunday',
  1: 'Monday',
  2: 'Tuesday',
  3: 'Wednesday',
  4: 'Thursday',
  5: 'Friday',
  6: 'Saturday',
};

const toISODate = (d: Date) => d.toISOString().split('T')[0];

const timeToMinutes = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

const expandRangesToSlots = (ranges: AvailabilityRange[], booked: Set<string>) => {
  const result: string[] = [];

  for (const r of ranges) {
    if (!r?.start || !r?.end) continue;
    const start = timeToMinutes(r.start);
    const end = timeToMinutes(r.end);
    if (Number.isNaN(start) || Number.isNaN(end) || end <= start) continue;

    for (let mins = start; mins < end; mins += 30) {
      const hh = String(Math.floor(mins / 60)).padStart(2, '0');
      const mm = String(mins % 60).padStart(2, '0');
      const t = `${hh}:${mm}`;
      if (!booked.has(t)) result.push(t);
    }
  }

  return result;
};

const normalizeDaySlotsToTimes = (daySlots: Array<string> | AvailabilityRange[], booked: Set<string>) => {
  if (!Array.isArray(daySlots) || daySlots.length === 0) return [];

  const first = daySlots[0] as any;

  // Case 1: already string slots ["09:00","09:30"]
  if (typeof first === 'string') {
    return (daySlots as string[]).filter(t => !booked.has(t)).slice().sort();
  }

  // Case 2: ranges [{start,end},...]
  if (typeof first === 'object' && first?.start && first?.end) {
    return expandRangesToSlots(daySlots as AvailabilityRange[], booked).slice().sort();
  }

  return [];
};

const TherapistProfileModal = ({
  therapist,
  onClose,
}: {
  therapist: Therapist;
  onClose: () => void;
}) => {
  const [ratings, setRatings] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [nextAvailableSlots, setNextAvailableSlots] = useState<DaySlots[]>([]);
  const navigate = useNavigate();

  // Prevent background scroll while modal open
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  // Fetch ratings
  useEffect(() => {
    const fetchRatings = async () => {
      setLoading(true);
      const reviewsQuery = query(
        collection(db, 'reviews'),
        where('therapistId', '==', therapist.id)
      );
      const snapshot = await getDocs(reviewsQuery);
      const docs = snapshot.docs.map((d) => d.data() as Review);
      setRatings(docs);
      setLoading(false);
    };

    fetchRatings().catch((err) => {
      console.error(err);
      setLoading(false);
    });
  }, [therapist.id]);

  // Rating stats (safe)
  const ratingStats = useMemo(() => {
    const count = ratings.length;
    if (!count) return { avg: 0, label: 'No ratings yet', count: 0 };
    const avg = ratings.reduce((acc, r) => acc + (r.rating || 0), 0) / count;
    return { avg, label: avg.toFixed(1), count };
  }, [ratings]);

  // Fetch next available slots (optimized: 1 appointments query for next 7 days)
  useEffect(() => {
    const fetchNextAvailableSlots = async () => {
      const availability = therapist.availability;

      // No availability configured
      if (!availability || Object.keys(availability).length === 0) {
        setNextAvailableSlots([]);
        return;
      }

      // Has any configured slots?
      const hasAnyConfiguredSlots = Object.keys(availability).some((day) => {
        const v = availability[day];
        return Array.isArray(v) && v.length > 0;
      });

      if (!hasAnyConfiguredSlots) {
        setNextAvailableSlots([]);
        return;
      }

      const today = new Date();
      const startDate = toISODate(today);
      const end = new Date(today);
      end.setDate(end.getDate() + 6);
      const endDate = toISODate(end);

      // ONE query for therapist's appointments in next 7 days
      const appointmentsQuery = query(
        collection(db, 'appointments'),
        where('therapistId', '==', therapist.id),
        where('date', '>=', startDate),
        where('date', '<=', endDate),
        where('status', 'in', ['confirmed', 'pending'])
      );

      const appointmentsSnap = await getDocs(appointmentsQuery);

      // Map booked times by date
      const bookedByDate = new Map<string, Set<string>>();
      appointmentsSnap.docs.forEach((d) => {
        const a = d.data() as any;
        if (!a.date || !a.time) return;
        if (!bookedByDate.has(a.date)) bookedByDate.set(a.date, new Set());
        bookedByDate.get(a.date)!.add(a.time);
      });

      const results: DaySlots[] = [];

      for (let i = 0; i < 7; i++) {
        const checkDate = new Date(today);
        checkDate.setDate(today.getDate() + i);

        const dateStr = toISODate(checkDate);
        const dayName = DAY_NAMES[checkDate.getDay()];

        const daySlotsRaw = availability[dayName];
        if (!daySlotsRaw || !Array.isArray(daySlotsRaw) || daySlotsRaw.length === 0) continue;

        const bookedSet = bookedByDate.get(dateStr) || new Set<string>();
        const availableTimes = normalizeDaySlotsToTimes(daySlotsRaw as any, bookedSet);

        if (availableTimes.length > 0) {
          results.push({
            date: checkDate,
            dayName: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : dayName,
            slots: availableTimes, // UI will show first 4 + more
          });
        }

        if (results.length >= 3) break; // show only next 3 available days
      }

      setNextAvailableSlots(results);
    };

    fetchNextAvailableSlots().catch(console.error);
  }, [therapist.id, therapist.availability]);

  const handleRatingSubmit = async (rating: number, review: string) => {
    const user = auth.currentUser;
    if (!user) return;

    try {
      await addDoc(collection(db, 'reviews'), {
        therapistId: therapist.id,
        userId: user.uid,
        rating,
        review,
        createdAt: serverTimestamp(),
      });

      // Refresh ratings
      const reviewsQuery = query(
        collection(db, 'reviews'),
        where('therapistId', '==', therapist.id)
      );
      const snapshot = await getDocs(reviewsQuery);
      const docs = snapshot.docs.map((d) => d.data() as Review);
      setRatings(docs);
    } catch (error) {
      console.error('Error submitting review:', error);
    }
  };

  const noAvailabilityConfigured =
    !therapist.availability || Object.keys(therapist.availability).length === 0;

  return (
    <div className={styles.modalOverlay} onClick={onClose}>
      <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
        <button className={styles.closeButton} onClick={onClose} aria-label="Close modal">
          ×
        </button>

        <div className={styles.profileHeader}>
          <img
            src={therapist.avatar || 'https://via.placeholder.com/150'}
            alt={therapist.name}
            className={styles.avatar}
            loading="lazy"
          />
          <div className={styles.headerInfo}>
            <h2>{therapist.name}</h2>
            <p className={styles.specialization}>{therapist.specialization}</p>

            <div className={styles.rating}>
              <span className={styles.stars}>
                {'⭐'.repeat(Math.round(ratingStats.avg))}
              </span>
              <span>
                {ratingStats.label} ({ratingStats.count} reviews)
              </span>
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
                      {day.slots.slice(0, 4).map((slot, slotIndex) => (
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
            ) : noAvailabilityConfigured ? (
              <p className={styles.noAvailability}>
                ⚠️ This therapist hasn't set up their availability yet. Please check back later or contact them directly.
              </p>
            ) : (
              <p className={styles.noAvailability}>
                📅 No available slots in the next 7 days. All times are currently booked.
              </p>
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

          <div className={styles.reviewsSection}>
            <h3>Reviews & Ratings</h3>
            {!loading && ratings.length > 0 && <p>Based on {ratings.length} reviews.</p>}

            <TherapistRating therapistId={therapist.id} onRatingSubmit={handleRatingSubmit} />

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

        <div className={styles.actions}>
          <button
            className={styles.bookBtn}
            onClick={() => navigate(`/booking/${therapist.id}`)}
            disabled={nextAvailableSlots.length === 0}
          >
            {nextAvailableSlots.length > 0 ? '📅 Book Appointment' : '📋 Join Waitlist'}
          </button>

          <div className={styles.secondaryActions}>
            <button className={styles.messageBtn} type="button">
              💬 Send Message
            </button>
            <button className={styles.favoriteBtn} type="button">
              ❤️ Save to Favorites
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TherapistProfileModal;
