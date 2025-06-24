import React, { useEffect, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { auth, db } from '../firebase';
import styles from '../styles/TherapistDashboard.module.scss';

const TherapistDashboard = () => {
  const [appointments, setAppointments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchAppointments = async () => {
      const user = auth.currentUser;
      if (!user) return;

      const q = query(collection(db, 'appointments'), where('therapistId', '==', user.uid));
      const snapshot = await getDocs(q);
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setAppointments(data);
      setLoading(false);
    };

    fetchAppointments();
  }, []);

  return (
    <div className={styles.dashboardContainer}>
      <h1>Therapist Dashboard</h1>
      <p>Manage your upcoming sessions and view client bookings.</p>

      {loading ? (
        <p className={styles.status}>Loading your appointments...</p>
      ) : appointments.length === 0 ? (
        <p className={styles.status}>No appointments scheduled.</p>
      ) : (
        <div className={styles.appointmentsList}>
          {appointments.map(app => (
            <div key={app.id} className={styles.appointmentCard}>
              <p><strong>Date:</strong> {app.date}</p>
              <p><strong>Time:</strong> {app.time}</p>
              <p><strong>Client ID:</strong> {app.userId}</p>
              <p><strong>Status:</strong> {app.status}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default TherapistDashboard;
