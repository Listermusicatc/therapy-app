import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { db, auth } from '../firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import Layout from '../components/Layout';
import styles from '../styles/Booking.module.scss';

const Booking = () => {
  const { therapistId } = useParams();
  const navigate = useNavigate();
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [loading, setLoading] = useState(false);

  const handleBooking = async (e: React.FormEvent) => {
    e.preventDefault();

    const user = auth.currentUser;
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
    navigate('/dashboard'); // Redirect after booking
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
