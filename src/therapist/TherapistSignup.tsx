import React, { useState } from 'react';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { useNavigate } from 'react-router-dom';
import styles from '../styles/TherapistSignup.module.scss';

const TherapistSignup = () => {
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [experience, setExperience] = useState('');
  const [specialties, setSpecialties] = useState('');
  const [bio, setBio] = useState('');
  const [languages, setLanguages] = useState('');
  const [certifications, setCertifications] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setLoading(true);
      const userCred = await createUserWithEmailAndPassword(auth, email, password);
      const uid = userCred.user.uid;

      await setDoc(doc(db, 'therapists', uid), {
        id: uid,
        name: fullName,
        email,
        experience,
        specialties: specialties.split(',').map(s => s.trim()),
        bio,
        languages: languages.split(',').map(l => l.trim()),
        certifications: certifications.split(',').map(c => c.trim()),
        createdAt: new Date(),
      });

      await setDoc(doc(db, 'users', uid), {
        role: 'therapist',
        email,
      });

      navigate('/therapist/dashboard');
    } catch (error: any) {
      alert(error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.signupPage}>
      <h2>Therapist Registration</h2>
      <form className={styles.signupForm} onSubmit={handleSignup}>
        <input
          type="text"
          placeholder="Full Name"
          value={fullName}
          onChange={e => setFullName(e.target.value)}
          required
        />
        <input
          type="email"
          placeholder="Email"
          value={email}
          onChange={e => setEmail(e.target.value)}
          required
        />
        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          required
        />
        <input
          type="text"
          placeholder="Years of Experience"
          value={experience}
          onChange={e => setExperience(e.target.value)}
          required
        />
        <input
          type="text"
          placeholder="Specialties (comma separated)"
          value={specialties}
          onChange={e => setSpecialties(e.target.value)}
        />
        <input
          type="text"
          placeholder="Languages Spoken (comma separated)"
          value={languages}
          onChange={e => setLanguages(e.target.value)}
        />
        <input
          type="text"
          placeholder="Certifications (comma separated)"
          value={certifications}
          onChange={e => setCertifications(e.target.value)}
        />
        <textarea
          placeholder="Bio"
          value={bio}
          onChange={e => setBio(e.target.value)}
          required
        />
        <button type="submit" disabled={loading}>
          {loading ? 'Creating Account...' : 'Register'}
        </button>
      </form>
    </div>
  );
};

export default TherapistSignup;
