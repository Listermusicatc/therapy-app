import React, { useEffect, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import Layout from '../components/Layout';
import TherapistCard from '../components/TherapistCard';
import TherapistProfileModal from '../components/TherapistProfileModal';
import styles from '../styles/Therapists.module.scss';

const Therapists = () => {
  const [therapists, setTherapists] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTherapist, setSelectedTherapist] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchTherapists = async () => {
      const snapshot = await getDocs(collection(db, 'therapists'));
      const therapistsData = await Promise.all(
        snapshot.docs.map(async (docSnap) => {
          const therapist: any = { id: docSnap.id, ...docSnap.data() };

          // Fetch reviews for this therapist
          const reviewsQuery = query(
            collection(db, 'reviews'),
            where('therapistId', '==', docSnap.id)
          );
          const reviewsSnap = await getDocs(reviewsQuery);
          const reviews = reviewsSnap.docs.map(reviewDoc => reviewDoc.data());

          // Calculate average rating
          if (reviews.length > 0) {
            const totalRating = reviews.reduce((sum: number, review: any) => sum + (review.rating || 0), 0);
            therapist.rating = totalRating / reviews.length;
            therapist.reviewCount = reviews.length;
          } else {
            therapist.rating = 0;
            therapist.reviewCount = 0;
          }

          return therapist;
        })
      );

      setTherapists(therapistsData);
      setLoading(false);
    };
    fetchTherapists();
  }, []);

  const filteredTherapists = therapists.filter(t =>
    t.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (t.specialization || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <Layout>
      <div className={styles.therapistsPage}>
        <h1>Find a Therapist</h1>
        <p>Browse and book a session with professional therapists.</p>

        <input
          className={styles.searchInput}
          type="text"
          placeholder="Search by name or specialization..."
          value={searchTerm}
          onChange={e => setSearchTerm(e.target.value)}
        />

        {loading ? (
          <p className={styles.status}>Loading therapists...</p>
        ) : filteredTherapists.length === 0 ? (
          <p className={styles.status}>No therapists found.</p>
        ) : (
          <div className={styles.grid}>
            {filteredTherapists.map(t => (
              <TherapistCard
                key={t.id}
                therapist={t}
                onClick={() => setSelectedTherapist(t)}
              />
            ))}
          </div>
        )}

        {selectedTherapist && (
          <TherapistProfileModal
            therapist={selectedTherapist}
            onClose={() => setSelectedTherapist(null)}
          />
        )}
      </div>
    </Layout>
  );
};

export default Therapists;
