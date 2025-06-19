import React, { useEffect, useState } from 'react';
import { collection, query, where, getDocs, updateDoc, doc } from 'firebase/firestore';
import { db, auth } from '../firebase';
import Layout from '../components/Layout';
import styles from '../styles/TherapistDashboard.module.scss';

const TherapistDashboard = () => {
  const [appointments, setAppointments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchAppointments = async () => {
      const user = auth.currentUser;
      if (!user) return;

      const q = query(
        collection(db, 'appointments'),
        where('therapistId', '==', user.uid)
      );
      const snapshot = await getDocs(q);
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setAppointments(docs);
      setLoading(false);
    };

    fetchAppointments();
  }, []);

  const handleStatusChange = async (id: string, status: 'approved' | 'declined') => {
    await updateDoc(doc(db, 'appointments', id), { status });
    setAppointments(prev =>
      prev.map(appt => (appt.id === id ? { ...appt, status } : appt))
    );
  };

  return (
    <Layout>
      <div className={styles.dashboardPage}>
        <h1>My Appointments</h1>

        {loading ? (
          <p>Loading...</p>
        ) : appointments.length === 0 ? (
          <p>No appointments found.</p>
        ) : (
          <div className={styles.appointmentsGrid}>
            {appointments.map(appt => (
              <div key={appt.id} className={styles.card}>
                <p><strong>Date:</strong> {appt.date}</p>
                <p><strong>Time:</strong> {appt.time}</p>
                <p><strong>Client ID:</strong> {appt.userId}</p>
                <p>
                  <strong>Status:</strong>{' '}
                  <span
                    className={`${styles.badge} ${
                      styles[appt.status] || styles.pending
                    }`}
                  >
                    {appt.status}
                  </span>
                </p>
                {appt.status === 'pending' && (
                  <div className={styles.actions}>
                    <button onClick={() => handleStatusChange(appt.id, 'approved')}>
                      ✅ Approve
                    </button>
                    <button onClick={() => handleStatusChange(appt.id, 'declined')}>
                      ❌ Decline
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
};

export default TherapistDashboard;
