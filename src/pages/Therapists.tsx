import React, { useEffect, useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import Layout from '../components/Layout';
import TherapistCard from '../components/TherapistCard';
import TherapistProfileModal from '../components/TherapistProfileModal'
import styles from '../styles/Therapists.module.scss';

const Therapists = () => {
  const [therapists, setTherapists] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterSpecialization, setFilterSpecialization] = useState('');
  const [selectedTherapist, setSelectedTherapist] = useState<any | null>(null); // Modal State

  useEffect(() => {
    const fetchTherapists = async () => {
      const snapshot = await getDocs(collection(db, 'therapists'));
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setTherapists(docs);
      setLoading(false);
    };
    fetchTherapists();
  }, []);

  const filteredTherapists = therapists.filter((t) => {
    const matchesSearch = t.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      t.specialization.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesFilter = filterSpecialization ? t.specialization === filterSpecialization : true;
    return matchesSearch && matchesFilter;
  });

  const specializations = Array.from(new Set(therapists.map(t => t.specialization)));

  return (
    <Layout>
      <div className={styles.therapistsPage}>
        <h1>Available Therapists</h1>
        <p>Browse and connect with licensed professionals.</p>

        <div className={styles.controls}>
          <input
            type="text"
            placeholder="Search therapists..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className={styles.searchInput}
          />
          <select
            value={filterSpecialization}
            onChange={(e) => setFilterSpecialization(e.target.value)}
            className={styles.filterSelect}
          >
            <option value="">All Specializations</option>
            {specializations.map((spec, idx) => (
              <option key={idx} value={spec}>{spec}</option>
            ))}
          </select>
        </div>

        {loading ? (
          <p className={styles.status}>Loading therapists...</p>
        ) : filteredTherapists.length === 0 ? (
          <p className={styles.status}>No therapists match your search.</p>
        ) : (
          <div className={styles.grid}>
            {filteredTherapists.map(t => (
              <TherapistCard 
                key={t.id} 
                therapist={t} 
                onClick={() => setSelectedTherapist(t)} // 👈 Open Modal on Click
              />
            ))}
          </div>
        )}
      </div>

      {selectedTherapist && (
        <TherapistProfileModal
          therapist={selectedTherapist}
          onClose={() => setSelectedTherapist(null)}
        />
      )}
    </Layout>
  );
};

export default Therapists;
