import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { auth, db } from '../firebase';
import { doc, setDoc } from 'firebase/firestore';
import styles from '../styles/TherapistProfileSetup.module.scss';

const TherapistProfileSetup = () => {
  const [fullName, setFullName] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [experience, setExperience] = useState('');
  const [languages, setLanguages] = useState('');
  const [certifications, setCertifications] = useState('');
  const [bio, setBio] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const user = auth.currentUser;
      if (!user) throw new Error('User not authenticated');

      await setDoc(doc(db, 'therapists', user.uid), {
        id: user.uid,
        name: fullName,
        specialization,
        experience,
        languages: languages.split(',').map(lang => lang.trim()),
        certifications: certifications.split(',').map(cert => cert.trim()),
        bio,
        createdAt: new Date().toISOString(),
      });

      navigate('/therapist/dashboard');
    } catch (err: any) {
      alert(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.profileSetupContainer}>
      <h2>Therapist Profile Setup</h2>
      <form onSubmit={handleSubmit} className={styles.form}>
        <input
          type="text"
          placeholder="Full Name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          required
        />
        <input
          type="text"
          placeholder="Specialization (e.g., Anxiety, PTSD)"
          value={specialization}
          onChange={(e) => setSpecialization(e.target.value)}
          required
        />
        <input
          type="number"
          placeholder="Years of Experience"
          value={experience}
          onChange={(e) => setExperience(e.target.value)}
          required
        />
        <input
          type="text"
          placeholder="Languages (comma-separated)"
          value={languages}
          onChange={(e) => setLanguages(e.target.value)}
        />
        <input
          type="text"
          placeholder="Certifications (comma-separated)"
          value={certifications}
          onChange={(e) => setCertifications(e.target.value)}
        />
        <textarea
          placeholder="Short Bio"
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          rows={4}
        />
        <button type="submit" disabled={loading}>
          {loading ? 'Saving...' : 'Complete Profile'}
        </button>
      </form>
    </div>
  );
};

export default TherapistProfileSetup;
