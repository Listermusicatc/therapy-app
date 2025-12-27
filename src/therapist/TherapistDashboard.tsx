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
  onSnapshot,
} from 'firebase/firestore';
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { useNavigate } from 'react-router-dom';
import { auth, db, storage } from '../firebase';
import Layout from '../components/Layout';
import { useToast } from '../context/ToastContext';
import { Calendar, dateFnsLocalizer } from 'react-big-calendar';
import { format, parse, startOfWeek, getDay } from 'date-fns';
import { enUS } from 'date-fns/locale';
import 'react-big-calendar/lib/css/react-big-calendar.css';
import styles from '../styles/TherapistDashboard.module.scss';

const localizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek,
  getDay,
  locales: {
    'en-US': enUS,
  },
});

const TherapistDashboard = () => {
  const [appointments, setAppointments] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [selectedClient, setSelectedClient] = useState<any>(null);
  const [clientModalOpen, setClientModalOpen] = useState(false);
  const [clientAppointments, setClientAppointments] = useState<any[]>([]);
  const [editingApptId, setEditingApptId] = useState<string | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editStatus, setEditStatus] = useState('');
  const [apptSaving, setApptSaving] = useState(false);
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

  // Calendar events
  const [calendarEvents, setCalendarEvents] = useState<any[]>([]);

  const navigate = useNavigate();
  const user = auth.currentUser;
  const toast = useToast();
  const defaultAvatar = "https://cdn.pixabay.com/photo/2016/08/08/09/17/avatar-1577909_1280.png";
  const today = new Date().toLocaleDateString(undefined, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const handleStartVideo = async (appId: string) => {
    // generate an unguessable token for this session
    const generateToken = () => {
      try {
        const arr = new Uint8Array(16);
        window.crypto.getRandomValues(arr);
        return Array.from(arr).map((b) => ('0' + b.toString(16)).slice(-2)).join('');
      } catch (e) {
        return Math.random().toString(36).slice(2) + Date.now().toString(36);
      }
    };
    const token = generateToken();
    const roomName = `therapy-${appId}-${token}`;
    try {
      // optimistic UI
      setAppointments((prev) => prev.map((p) => (p.id === appId ? { ...p, status: 'started', roomToken: token, roomName } : p)));
      const apptRef = doc(db, 'appointments', appId);
      await retryWithBackoff(() => updateDoc(apptRef, {
        status: 'started',
        roomToken: token,
        roomName,
        startedAt: serverTimestamp(),
      }));
      toast.push({ message: 'Session started', type: 'success' });
    } catch (err) {
      console.error('Failed to mark appointment started', err);
      toast.push({ message: 'Failed to start session', type: 'error' });
    }
    // navigate using the token only
    navigate(`/video-session?room=${token}`);
  };

  // retry helper
  const retryWithBackoff = async <T,>(fn: () => Promise<T>, retries = 2, delay = 500): Promise<T> => {
    try {
      return await fn();
    } catch (err) {
      if (retries <= 0) throw err;
      await new Promise((res) => setTimeout(res, delay));
      return retryWithBackoff(fn, retries - 1, delay * 2);
    }
  };

  useEffect(() => {
    if (!user) return;

    // Real-time listener for therapist appointments
    const q = query(collection(db, 'appointments'), where('therapistId', '==', user.uid));
    const unsub = onSnapshot(q, async (snapshot: any) => {
      const data = snapshot.docs.map((d: any) => ({ id: d.id, ...(d.data() as any) }));

      // Check for past appointments and mark as cancelled
      const now = new Date();
      for (const appt of data) {
        try {
          if ((appt.status === 'pending' || appt.status === 'confirmed') && appt.date && appt.time) {
            // Parse as ISO: 'YYYY-MM-DD' + 'T' + 'HH:MM'
            const iso = `${appt.date}T${appt.time}`;
            const apptDateTime = new Date(iso);
            if (!isNaN(apptDateTime.getTime()) && apptDateTime < now) {
              const apptRef = doc(db, 'appointments', appt.id);
              await updateDoc(apptRef, { status: 'cancelled' });
            }
          }
        } catch (err) {
          console.error('Failed to cancel past appointment', err);
        }
      }

      setAppointments(data);

      // Convert appointments to calendar events
      const events = data.map((appt: any) => {
        const start = new Date(`${appt.date}T${appt.time}`);
        const end = new Date(start.getTime() + 60 * 60 * 1000); // Assume 1 hour
        return {
          id: appt.id,
          title: `Appointment with ${appt.userId}`,
          start,
          end,
          resource: appt,
        };
      });
      setCalendarEvents(events);

      setLoading(false);
    });

    // fetch profile once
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

    fetchProfile();

    return () => unsub();
  }, [user]);

  // derive clients from appointments
  useEffect(() => {
    const userIds = Array.from(new Set(appointments.map((a) => a.userId).filter(Boolean)));
    if (userIds.length === 0) {
      setClients([]);
      return;
    }

    (async () => {
      try {
        const clientDocs = await Promise.all(
          userIds.map((id) => getDoc(doc(db, 'users', id)))
        );
        const list = clientDocs.map((snap, i) => ({
          id: userIds[i],
          ...(snap.exists() ? snap.data() : { email: '', name: '' }),
        }));
        setClients(list);
      } catch (err) {
        console.error('Failed to load clients', err);
      }
    })();
  }, [appointments]);

  const openClientModal = (client: any) => {
    setSelectedClient(client);
    const appts = appointments.filter((a) => a.userId === client.id);
    setClientAppointments(appts);
    setClientModalOpen(true);
  };

  const closeClientModal = () => {
    setSelectedClient(null);
    setClientAppointments([]);
    setEditingApptId(null);
    setClientModalOpen(false);
  };

  const beginEditAppt = (appt: any) => {
    setEditingApptId(appt.id);
    setEditDate(appt.date || '');
    setEditTime(appt.time || '');
    setEditStatus(appt.status || 'pending');
  };

  const cancelAppointment = async (id: string) => {
    // optimistic update
    const prev = appointments;
    setAppointments((s) => s.map((a) => (a.id === id ? { ...a, status: 'cancelled' } : a)));
    try {
      await retryWithBackoff(() => updateDoc(doc(db, 'appointments', id), { status: 'cancelled' }));
      toast.push({ message: 'Appointment cancelled', type: 'success' });
    } catch (err) {
      console.error('Failed to cancel appointment', err);
      setAppointments(prev);
      toast.push({ message: 'Failed to cancel appointment', type: 'error' });
    }
  };

  const completeAppointment = async (id: string) => {
    const prev = appointments;
    setAppointments((s) => s.map((a) => (a.id === id ? { ...a, status: 'completed' } : a)));
    try {
      await retryWithBackoff(() => updateDoc(doc(db, 'appointments', id), { status: 'completed', endedAt: serverTimestamp() }));
      toast.push({ message: 'Appointment marked completed', type: 'success' });
    } catch (err) {
      console.error('Failed to complete appointment', err);
      setAppointments(prev);
      toast.push({ message: 'Failed to mark completed', type: 'error' });
    }
  };

  const saveAppointmentEdits = async (id: string) => {
    if (!id) return;
    setApptSaving(true);
    const prev = appointments;
    setAppointments((s) => s.map((a) => (a.id === id ? { ...a, date: editDate, time: editTime, status: editStatus } : a)));
    try {
      const apptRef = doc(db, 'appointments', id);
      await retryWithBackoff(() => updateDoc(apptRef, {
        date: editDate,
        time: editTime,
        status: editStatus,
      }));
      setEditingApptId(null);
      toast.push({ message: 'Appointment updated', type: 'success' });
    } catch (err) {
      console.error('Failed to save appointment edits', err);
      setAppointments(prev);
      toast.push({ message: 'Failed to update appointment', type: 'error' });
    }
    setApptSaving(false);
  };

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
  const pending = appointments.filter((a) => a.status === 'pending');
  const completed = appointments.filter((a) => a.status === 'completed');
  const cancelled = appointments.filter((a) => a.status === 'cancelled');
  const now = new Date();
  const upcoming = appointments
    .filter((a) => {
      if (a.status !== 'pending' && a.status !== 'confirmed') return false;
      const apptDateTime = new Date(`${a.date} ${a.time}`);
      return apptDateTime > now;
    })
    .slice(0, 5);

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

        <div className={styles.calendarSection}>
          <h2>Appointment Calendar</h2>
          <Calendar
            localizer={localizer}
            events={calendarEvents}
            startAccessor="start"
            endAccessor="end"
            style={{ height: 500 }}
            onSelectEvent={(event) => {
              // Handle event click, maybe open modal or navigate
              console.log('Selected event:', event);
            }}
          />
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

        <div className={styles.clientsSection}>
          <h2>Clients</h2>
          {clients.length === 0 ? (
            <p><em>No clients yet.</em></p>
          ) : (
            <ul className={styles.clientList}>
              {clients.map((c) => (
                <li key={c.id} className={styles.clientCard}>
                  <div className={styles.clientInfo}>
                    <img src={c.avatar || defaultAvatar} alt="client avatar" className={styles.clientAvatar} />
                    <div>
                      <strong>{c.name || c.email || c.id}</strong>
                      <div className={styles.clientEmail}>{c.email}</div>
                    </div>
                  </div>
                  <div>
                    <button onClick={() => openClientModal(c)}>View Appointments</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {clientModalOpen && selectedClient && (
          <div className={styles.modalOverlay}>
            <div className={styles.modalContent}>
              <h2>Appointments for {selectedClient.name || selectedClient.email || selectedClient.id}</h2>
              {clientAppointments.length === 0 ? (
                <p>No appointments for this client.</p>
              ) : (
                <ul className={styles.clientApptList}>
                  {clientAppointments.map((a) => (
                    <li key={a.id} className={styles.appointmentCardSmall}>
                      <div>
                        <strong>{a.date}</strong> at <strong>{a.time}</strong>
                        <div>Status: <span className={`${styles.badge} ${styles[a.status]}`}>{a.status}</span></div>
                      </div>
                      <div className={styles.apptActions}>
                        <button onClick={() => beginEditAppt(a)}>Edit</button>
                        <button onClick={() => cancelAppointment(a.id)}>Cancel</button>
                        <button onClick={() => completeAppointment(a.id)}>Mark Completed</button>
                      </div>

                      {editingApptId === a.id && (
                        <div className={styles.editForm}>
                          <input type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} />
                          <input type="time" value={editTime} onChange={(e) => setEditTime(e.target.value)} />
                          <select value={editStatus} onChange={(e) => setEditStatus(e.target.value)}>
                            <option value="pending">pending</option>
                            <option value="confirmed">confirmed</option>
                            <option value="started">started</option>
                            <option value="completed">completed</option>
                            <option value="cancelled">cancelled</option>
                          </select>
                          <div className={styles.modalButtons}>
                            <button onClick={() => saveAppointmentEdits(a.id)} disabled={apptSaving}>{apptSaving ? 'Saving...' : 'Save'}</button>
                            <button onClick={() => setEditingApptId(null)}>Close</button>
                          </div>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              <div className={styles.modalButtons}>
                <button onClick={closeClientModal}>Close</button>
              </div>
            </div>
          </div>
        )}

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
