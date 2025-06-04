import React, { useEffect, useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import Layout from '../components/Layout';
import TherapistCard from '../components/TherapistCard';
import styles from '../styles/Therapists.module.scss';

const Therapists = () => {
  const [therapists, setTherapists] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchTherapists = async () => {
      const snapshot = await getDocs(collection(db, 'therapists'));
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setTherapists(docs);
      setLoading(false);
    };
    fetchTherapists();
  }, []);

  return (
    <Layout>
      <div className={styles.therapistsPage}>
        <h1>Available Therapists</h1>
        <p>Browse and connect with licensed professionals.</p>

        {loading ? (
          <p className={styles.status}>Loading therapists...</p>
        ) : therapists.length === 0 ? (
          <p className={styles.status}>No therapists available.</p>
        ) : (
          <div className={styles.grid}>
            {therapists.map(t => (
              <TherapistCard key={t.id} therapist={t} />
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
};

export default Therapists;
