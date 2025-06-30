import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { auth, db } from '../firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import Layout from '../components/Layout';
import styles from '../styles/Booking.module.scss';

const Booking = () => {
  const { therapistId } = useParams();
  const navigate = useNavigate();
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [loading, setLoading] = useState(false);
  const [user, setUser] = useState<any | null>(null);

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
    <Layout>
      <div className={styles.bookingPage}>
        <h1>Book a Session</h1>
        <form onSubmit={handleBooking} className={styles.bookingForm}>
          <label>
            Select Date:
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </label>
          <label>
            Select Time:
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              required
            />
          </label>
          <button type="submit" disabled={loading}>
            {loading ? 'Booking...' : 'Confirm Booking'}
          </button>
        </form>
      </div>
    </Layout>
  );
};

export default Booking;
