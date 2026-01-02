import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { auth, db } from '../firebase';
import { collection, addDoc, serverTimestamp, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import styles from '../styles/TherapistBooking.module.scss';

const TherapistBooking = () => {
  const { therapistId } = useParams();
  const navigate = useNavigate();
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [loading, setLoading] = useState(false);
  const [user, setUser] = useState<any | null>(null);
  const [therapist, setTherapist] = useState<any>(null);
  const [availability, setAvailability] = useState<any>({});
  const [availableSlots, setAvailableSlots] = useState<string[]>([]);
  const [ratings, setRatings] = useState<any[]>([]);
  const [nextAvailableSlots, setNextAvailableSlots] = useState<any[]>([]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      if (u) {
        setUser(u);
      } else {
        navigate('/login');
      }
    });
    return () => unsub();
  }, [navigate]);

  useEffect(() => {
    if (!therapistId) return;

    const fetchTherapist = async () => {
      const therapistRef = doc(db, 'therapists', therapistId);
      const snap = await getDoc(therapistRef);
      if (snap.exists()) {
        const data = snap.data();
        setTherapist({ id: snap.id, ...data });
        setAvailability(data.availability || {});
      }
    };

    fetchTherapist();
  }, [therapistId]);

  useEffect(() => {
    if (!therapist?.id) return;

    const fetchRatings = async () => {
      const reviewsQuery = query(
        collection(db, 'reviews'),
        where('therapistId', '==', therapist.id)
      );
      const snapshot = await getDocs(reviewsQuery);
      const docs = snapshot.docs.map(doc => doc.data());
      setRatings(docs);
    };
    fetchRatings();
  }, [therapist?.id]);

  useEffect(() => {
    const fetchNextAvailableSlots = async () => {
      if (!therapist?.availability || Object.keys(therapist.availability).length === 0) {
        setNextAvailableSlots([]);
        return;
      }

      const hasAnyConfiguredSlots = Object.values(therapist.availability).some((daySlots: any) =>
        Array.isArray(daySlots) && daySlots.length > 0
      );

      if (!hasAnyConfiguredSlots) {
        setNextAvailableSlots([]);
        return;
      }

      const slots = [];
      const today = new Date();

      for (let i = 0; i < 7; i++) {
        const checkDate = new Date(today);
        checkDate.setDate(today.getDate() + i);

        const dayName = checkDate.toLocaleDateString('en-US', { weekday: 'long' });
        const daySlots = therapist.availability[dayName] || [];

        if (daySlots.length > 0) {
          const dateStr = checkDate.toISOString().split('T')[0];
          const appointmentsQuery = query(
            collection(db, 'appointments'),
            where('therapistId', '==', therapist.id),
            where('date', '==', dateStr),
            where('status', 'in', ['confirmed', 'pending'])
          );

          const appointmentsSnap = await getDocs(appointmentsQuery);
          const bookedTimes = appointmentsSnap.docs.map(doc => doc.data().time);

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

            return slotTimes.slice(0, 3);
          });

          if (availableSlots.length > 0) {
            slots.push({
              date: checkDate,
              dayName: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : dayName,
              slots: availableSlots
            });
          }
        }

        if (slots.length >= 3) break;
      }

      setNextAvailableSlots(slots);
    };

    fetchNextAvailableSlots();
  }, [therapist?.id, therapist?.availability]);

  useEffect(() => {
    if (!date || Object.keys(availability).length === 0) {
      setAvailableSlots([]);
      return;
    }

    const selectedDate = new Date(date);
    const dayName = selectedDate.toLocaleDateString('en-US', { weekday: 'long' });
    const daySlots = availability[dayName] || [];

    const slots: string[] = [];
    daySlots.forEach((slot: any) => {
      if (slot.start && slot.end) {
        const [startHour, startMin] = slot.start.split(':').map(Number);
        const [endHour, endMin] = slot.end.split(':').map(Number);

        let currentHour = startHour;
        let currentMin = startMin;

        while (currentHour < endHour || (currentHour === endHour && currentMin < endMin)) {
          const timeStr = `${currentHour.toString().padStart(2, '0')}:${currentMin.toString().padStart(2, '0')}`;
          slots.push(timeStr);

          currentMin += 30;
          if (currentMin >= 60) {
            currentMin = 0;
            currentHour++;
          }
        }
      }
    });

    setAvailableSlots(slots);
  }, [date, availability]);

  const handleBooking = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!user) {
      alert('You must be logged in to book.');
      return;
    }

    if (!date || !time) {
      alert('Please select a date and time.');
      return;
    }

    if (!availableSlots.includes(time)) {
      alert('Selected time is not available. Please choose from available slots.');
      return;
    }

    setLoading(true);

    await addDoc(collection(db, 'appointments'), {
      therapistId,
      userId: user.uid,
      date,
      time,
      status: 'pending',
      createdAt: serverTimestamp(),
    });

    setLoading(false);
    alert('Session booked successfully!');
    navigate('/dashboard');
  };

  const averageRating = ratings.length > 0
    ? ratings.reduce((sum, r) => sum + (r.rating || 0), 0) / ratings.length
    : 0;

  if (!therapist) {
    return <div className={styles.loading}>Loading therapist information...</div>;
  }

  return (
    <div className={styles.bookingPage}>
      <div className={styles.header}>
        <button className={styles.backBtn} onClick={() => navigate('/dashboard/find-therapists')}>
          ← Back to Therapists
        </button>
        <h1>Book a Session</h1>
      </div>

      <div className={styles.content}>
        <div className={styles.therapistProfile}>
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
                  {'⭐'.repeat(Math.round(averageRating))}
                </span>
                <span>{averageRating.toFixed(1)} ({ratings.length} reviews)</span>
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
                <p className={styles.noAvailability}>⚠️ This therapist hasn't set up their availability yet. Please check back later.</p>
              ) : (
                <p className={styles.noAvailability}>📅 No available slots in the next 7 days. All times are currently booked.</p>
              )}
            </div>

            <div className={styles.sessionInfo}>
              <h3>💼 Session Details</h3>
              <div className={styles.detail}>
                <span className={styles.label}>Duration:</span>
                <span className={styles.value}>{therapist.sessionDuration || 60} minutes</span>
              </div>
              <div className={styles.detail}>
                <span className={styles.label}>Format:</span>
                <span className={styles.value}>{therapist.sessionType || 'Video Call'}</span>
              </div>
              <div className={styles.detail}>
                <span className={styles.label}>Price:</span>
                <span className={styles.value}>${therapist.sessionPrice || 100} per session</span>
              </div>
            </div>
          </div>
        </div>

        <div className={styles.bookingSection}>
          <h3>Select Date & Time</h3>
          <form onSubmit={handleBooking} className={styles.bookingForm}>
            <div className={styles.formGroup}>
              <label>Select Date:</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                min={new Date().toISOString().split('T')[0]}
                max={new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]}
                required
                className={styles.dateInput}
              />
            </div>

            {date && availableSlots.length > 0 && (
              <div className={styles.formGroup}>
                <label>Select Time:</label>
                <select
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  required
                  className={styles.timeSelect}
                >
                  <option value="">Choose a time</option>
                  {availableSlots.map(slot => (
                    <option key={slot} value={slot}>{slot}</option>
                  ))}
                </select>
              </div>
            )}

            {date && availableSlots.length === 0 && (
              <p className={styles.noSlots}>No available slots for this date. Please select a different date.</p>
            )}

            <button
              type="submit"
              disabled={loading || !time}
              className={styles.bookBtn}
            >
              {loading ? 'Booking...' : 'Confirm Booking'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default TherapistBooking;