import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDocs,
  query,
  updateDoc,
  where,
  getDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { useNavigate } from 'react-router-dom';
import { auth, db, storage } from '../firebase';
import Layout from '../components/Layout';
import styles from '../styles/TherapistDashboard.module.scss';

const TherapistDashboard = () => {
  const [appointments, setAppointments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showSettings, setShowSettings] = useState(false);

  // Profile fields
  const [avatar, setAvatar] = useState('');
  const [bio, setBio] = useState('');
  const [name, setName] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [experience, setExperience] = useState('');
  const [certifications, setCertifications] = useState('');
  const [languages, setLanguages] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [saving, setSaving] = useState(false);

  const navigate = useNavigate();
  const user = auth.currentUser;
  const defaultAvatar = "https://cdn.pixabay.com/photo/2016/08/08/09/17/avatar-1577909_1280.png";

  useEffect(() => {
    const fetchAppointments = async () => {
      if (!user) return;
      const q = query(collection(db, 'appointments'), where('therapistId', '==', user.uid));
      const snapshot = await getDocs(q);
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setAppointments(data);
      setLoading(false);
    };

    const fetchProfile = async () => {
      if (!user) return;
      const profileRef = doc(db, 'therapists', user.uid);
      const snap = await getDoc(profileRef);
      if (snap.exists()) {
        const data = snap.data();
        setAvatar(data?.avatar || '');
        setBio(data?.bio || '');
        setName(data?.name || '');
        setSpecialization(data?.specialization || '');
        setExperience(data?.experience || '');
        setCertifications((data?.certifications || []).join(', '));
        setLanguages((data?.languages || []).join(', '));
      }
    };

    fetchAppointments();
    fetchProfile();
  }, [user]);

  const handleSaveProfile = async () => {
    if (!user) return;
    setSaving(true);
    const profileRef = doc(db, 'therapists', user.uid);
    await updateDoc(profileRef, {
      avatar,
      bio,
      name,
      specialization,
      experience,
      certifications: certifications.split(',').map(c => c.trim()),
      languages: languages.split(',').map(l => l.trim()),
    });
    setSaving(false);
    setShowSettings(false);
  };

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    const storageRef = ref(storage, `avatars/${user.uid}`);
    const uploadTask = uploadBytesResumable(storageRef, file);

    uploadTask.on(
      'state_changed',
      (snapshot) => {
        const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
        setUploadProgress(progress);
      },
      (error) => {
        console.error(error);
      },
      async () => {
        const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
        setAvatar(downloadURL);
      }
    );
  };

  const today = new Date().toLocaleDateString(undefined, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const handleStartVideo = async (appId: string) => {
    const roomName = `therapy-${appId}`;
    try {
      const apptRef = doc(db, 'appointments', appId);
      await updateDoc(apptRef, {
        status: 'started',
        room: roomName,
        startedAt: serverTimestamp(),
      });
    } catch (err) {
      console.error('Failed to mark appointment started', err);
    }
    navigate(`/video-session?room=${roomName}`);
  };

  const pending = appointments.filter((a) => a.status === 'pending');
  const completed = appointments.filter((a) => a.status === 'completed');
  const cancelled = appointments.filter((a) => a.status === 'cancelled');
  const upcoming = appointments.slice(0, 5);

  return (
    <Layout>
      <div className={styles.dashboardContainer}>
        <header className={styles.header}>
          <div>
            <h1>Therapist Dashboard</h1>
            <p>Welcome back, {name || 'Therapist'}</p>
          </div>
          <div className={styles.profileArea}>
            <img
              src={avatar || defaultAvatar}
              alt="avatar"
              className={styles.avatar}
              onClick={() => setShowSettings(true)}
            />
            <span className={styles.date}>{today}</span>
          </div>
        </header>

        <div className={styles.overviewCards}>
          <div className={styles.card}><h3>Total Appointments</h3><p>{appointments.length}</p></div>
          <div className={styles.card}><h3>Pending</h3><p>{pending.length}</p></div>
          <div className={styles.card}><h3>Completed</h3><p>{completed.length}</p></div>
          <div className={styles.card}><h3>Cancelled</h3><p>{cancelled.length}</p></div>
        </div>

        <button
          className={styles.availabilityBtn}
          onClick={() => navigate('/therapist/availability')}
        >
          ⚡ Manage Availability
        </button>

        <div className={styles.upcomingSection}>
          <h2>Upcoming Appointments</h2>
          {loading ? (
            <p>Loading appointments...</p>
          ) : upcoming.length === 0 ? (
            <p><em>No appointments scheduled.</em></p>
          ) : (
            <ul className={styles.upcomingList}>
              {upcoming.map((app) => (
                <li key={app.id} className={styles.appointmentCard}>
                  <strong>{app.date}</strong> at <strong>{app.time}</strong> <br />
                  Client: <span>{app.userId}</span> <br />
                  Status:
                  <span className={`${styles.badge} ${styles[app.status]}`}>{app.status}</span><br />
                  <button
                    className={styles.joinBtn}
                    onClick={() => handleStartVideo(app.id)}
                  >
                    Start Video Call
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {showSettings && (
          <div className={styles.modalOverlay}>
            <div className={styles.modalContent}>
              <h2>Edit Profile</h2>
              <input type="file" accept="image/*" onChange={handleUpload} />
              {uploadProgress > 0 && uploadProgress < 100 && <p>Uploading: {Math.round(uploadProgress)}%</p>}

              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full Name"
              />
              <textarea
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Your bio..."
              />
              <input
                type="text"
                value={specialization}
                onChange={(e) => setSpecialization(e.target.value)}
                placeholder="Specialization"
              />
              <input
                type="number"
                value={experience}
                onChange={(e) => setExperience(e.target.value)}
                placeholder="Years of experience"
              />
              <input
                type="text"
                value={certifications}
                onChange={(e) => setCertifications(e.target.value)}
                placeholder="Certifications (comma-separated)"
              />
              <input
                type="text"
                value={languages}
                onChange={(e) => setLanguages(e.target.value)}
                placeholder="Languages spoken (comma-separated)"
              />

              <div className={styles.modalButtons}>
                <button onClick={handleSaveProfile} disabled={saving}>
                  {saving ? 'Saving...' : 'Save Profile'}
                </button>
                <button onClick={() => setShowSettings(false)}>Cancel</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
};

export default TherapistDashboard;
