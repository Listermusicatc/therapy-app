import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { auth, db } from '../firebase';
import { collection, addDoc, serverTimestamp, doc, getDoc } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import styles from '../styles/Booking.module.scss';

const Booking = () => {
  const { therapistId } = useParams();
  const navigate = useNavigate();
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [loading, setLoading] = useState(false);
  const [user, setUser] = useState<any | null>(null);
  const [availability, setAvailability] = useState<any>({});
  const [availableSlots, setAvailableSlots] = useState<string[]>([]);
  const [therapistName, setTherapistName] = useState('');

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

    // Fetch therapist profile for availability and name
    const fetchTherapist = async () => {
      const therapistRef = doc(db, 'therapists', therapistId);
      const snap = await getDoc(therapistRef);
      if (snap.exists()) {
        const data = snap.data();
        setAvailability(data.availability || {});
        setTherapistName(data.name || 'Therapist');
      }
    };

    fetchTherapist();
  }, [therapistId]);

  useEffect(() => {
    if (!date || Object.keys(availability).length === 0) {
      setAvailableSlots([]);
      return;
    }

    // Generate available time slots for selected date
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
          
          currentMin += 30; // 30-minute slots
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

    // Validate that the selected time is available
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

  return (
    <div className={styles.bookingPage}>
      <div className={styles.formContainer}>
        <h1>Book a Session</h1>
        <p className={styles.subtitle}>with {therapistName}</p>
        <form onSubmit={handleBooking} className={styles.bookingForm}>
          <label>
            Select Date:
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              min={new Date().toISOString().split('T')[0]} // Only future dates
              max={new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]} // Up to 3 months ahead
              required
            />
          </label>
          
          {date && availableSlots.length > 0 && (
            <label>
              Select Time:
              <select
                value={time}
                onChange={(e) => setTime(e.target.value)}
                required
              >
                <option value="">Choose a time</option>
                {availableSlots.map(slot => (
                  <option key={slot} value={slot}>{slot}</option>
                ))}
              </select>
            </label>
          )}
          
          {date && availableSlots.length === 0 && (
            <p>No available slots for this date. Please select a different date.</p>
          )}
          
          <button type="submit" disabled={loading || !time}>
            {loading ? 'Booking...' : 'Confirm Booking'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default Booking;
