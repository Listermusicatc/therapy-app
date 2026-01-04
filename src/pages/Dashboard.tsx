import React, { useEffect, useMemo, useRef, useState } from 'react';
import { auth, db } from '../firebase';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  orderBy,
  limit,
  where,
  updateDoc,
  Timestamp,
} from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import styles from '../styles/Dashboard.module.scss';
import { useToast } from '../context/ToastContext';

type AppointmentStatus = 'pending' | 'confirmed' | 'cancelled' | 'completed';

type Appointment = {
  id: string;
  userId: string;
  date?: string; // YYYY-MM-DD
  time?: string; // HH:mm
  status: AppointmentStatus;
  therapistId?: string;
};

type Reminder = Appointment & {
  hoursUntil: number;
  timeUntil: string;
};

type ChatMessage = {
  sender?: string;
  text?: string;
  timestamp?: Timestamp;
};

type JournalEntry = {
  title?: string;
  content?: string;
  createdAt?: Timestamp;
};

function parseApptDateTime(date?: string, time?: string) {
  if (!date || !time) return null;
  // Always parse in a predictable way: YYYY-MM-DDTHH:mm
  const dt = new Date(`${date}T${time}`);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function formatTimeUntil(hours: number) {
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} minutes`;
  return `${Math.round(hours * 10) / 10} hours`;
}

function getRelativeLabel(apptDT: Date, now: Date) {
  const diffMs = apptDT.getTime() - now.getTime();
  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diffMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));

  if (days > 0) return `In ${days} day${days > 1 ? 's' : ''}`;
  if (hours > 0) return `In ${hours} hour${hours > 1 ? 's' : ''}`;
  return 'Today';
}

const Dashboard = () => {
  const [userName, setUserName] = useState('Guest');
  const [recentMessages, setRecentMessages] = useState<ChatMessage[]>([]);
  const [recentJournal, setRecentJournal] = useState<JournalEntry[]>([]);
  const [upcomingAppointments, setUpcomingAppointments] = useState<Appointment[]>([]);
  const [appointmentReminders, setAppointmentReminders] = useState<Reminder[]>([]);
  const [loading, setLoading] = useState(true);

  const navigate = useNavigate();
  const toast = useToast();

  const [notificationPermission, setNotificationPermission] =
    useState<NotificationPermission>('default');

  // Prevent toast/notification spam across renders
  const notifiedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!('Notification' in window)) return;
    setNotificationPermission(Notification.permission);
  }, []);

  const requestNotifications = async () => {
    if (!('Notification' in window)) return;
    const perm = await Notification.requestPermission();
    setNotificationPermission(perm);
    if (perm === 'granted') toast.push({ message: 'Notifications enabled!', type: 'success' });
    if (perm === 'denied') toast.push({ message: 'Notifications blocked in browser settings.', type: 'info' });
  };

  async function loadUserName(user: User) {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);
    return snap.exists() ? (snap.data().name || user.email || 'User') : (user.email || 'User');
  }

  async function loadRecentMessages() {
    // NOTE: your messages path is hard-coded to general.
    // If you later want "my rooms only", we’ll adjust.
    const msgQuery = query(
      collection(db, 'chatrooms', 'general', 'messages'),
      orderBy('timestamp', 'desc'),
      limit(3)
    );
    const msgSnap = await getDocs(msgQuery);
    return msgSnap.docs.map(d => d.data() as ChatMessage);
  }

  async function loadRecentJournal(userId: string) {
    const journalQuery = query(
      collection(db, 'users', userId, 'journal'),
      orderBy('createdAt', 'desc'),
      limit(2)
    );
    const journalSnap = await getDocs(journalQuery);
    return journalSnap.docs.map(d => d.data() as JournalEntry);
  }

  async function loadUpcomingAppointments(userId: string) {
    // Query only pending/confirmed
    const upcomingQuery = query(
      collection(db, 'appointments'),
      where('userId', '==', userId),
      where('status', 'in', ['pending', 'confirmed'])
    );

    const snap = await getDocs(upcomingQuery);
    const now = new Date();

    const upcoming = snap.docs
      .map(d => ({ id: d.id, ...(d.data() as Omit<Appointment, 'id'>) }))
      .filter(appt => {
        const dt = parseApptDateTime(appt.date, appt.time);
        return dt ? dt > now : false;
      })
      .sort((a, b) => {
        const da = parseApptDateTime(a.date, a.time)!.getTime();
        const dbb = parseApptDateTime(b.date, b.time)!.getTime();
        return da - dbb;
      })
      .slice(0, 5);

    return upcoming;
  }

  // OPTIONAL: mark past pending/confirmed as cancelled, but do it safely & lightly
  async function cancelPastAppointments(userId: string) {
    // Only check pending/confirmed
    const qAll = query(
      collection(db, 'appointments'),
      where('userId', '==', userId),
      where('status', 'in', ['pending', 'confirmed'])
    );

    const snap = await getDocs(qAll);
    const now = new Date();

    // Keep it small: only update ones that are actually past
    const toCancel = snap.docs.filter(d => {
      const appt = d.data() as any;
      const dt = parseApptDateTime(appt.date, appt.time);
      return dt ? dt < now : false;
    });

    // Don’t block dashboard load if this fails
    await Promise.allSettled(
      toCancel.map(d => updateDoc(doc(db, 'appointments', d.id), { status: 'cancelled' }))
    );
  }

  function buildReminders(appts: Appointment[]) {
    const now = new Date();
    const reminders = appts
      .map(appt => {
        const dt = parseApptDateTime(appt.date, appt.time);
        if (!dt) return null;

        const diffMs = dt.getTime() - now.getTime();
        const hours = diffMs / (1000 * 60 * 60);

        if (hours <= 24 && hours > 0) {
          const timeUntil = formatTimeUntil(hours);
          return {
            ...appt,
            hoursUntil: Math.round(hours * 10) / 10,
            timeUntil,
          } as Reminder;
        }
        return null;
      })
      .filter(Boolean) as Reminder[];

    return reminders;
  }

  function fireReminderAlerts(reminders: Reminder[]) {
    reminders.forEach(r => {
      // Avoid duplicates
      if (notifiedRef.current.has(r.id)) return;

      // Toast if soon
      if (r.hoursUntil <= 2) {
        toast.push({
          message: `Appointment in ${r.timeUntil} with your therapist`,
          type: 'info',
        });
        notifiedRef.current.add(r.id);
      }

      // Browser notif only if granted + very soon
      if (notificationPermission === 'granted' && r.hoursUntil <= 1) {
        new Notification('Upcoming Therapy Session', {
          body: `Your appointment starts in ${r.timeUntil}`,
          icon: '/favicon.ico',
          tag: `appointment-${r.id}`,
        });
      }
    });
  }

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setLoading(true);

      if (!user) {
        setUserName('Guest');
        setRecentMessages([]);
        setRecentJournal([]);
        setUpcomingAppointments([]);
        setAppointmentReminders([]);
        setLoading(false);
        return;
      }

      try {
        const name = await loadUserName(user);
        setUserName(name);

        // Load in parallel
        const [msgs, journal, upcoming] = await Promise.all([
          loadRecentMessages(),
          loadRecentJournal(user.uid),
          loadUpcomingAppointments(user.uid),
        ]);

        setRecentMessages(msgs);
        setRecentJournal(journal);
        setUpcomingAppointments(upcoming);

        // reminders + notifications
        const reminders = buildReminders(upcoming);
        setAppointmentReminders(reminders);
        fireReminderAlerts(reminders);

        // cleanup old appts without blocking UI
        cancelPastAppointments(user.uid).catch(console.error);
      } catch (e) {
        console.error(e);
        toast.push({ message: 'Failed to load dashboard data.', type: 'error' });
      } finally {
        setLoading(false);
      }
    });

    return () => unsub();
    // include permission so notifications update correctly
  }, [toast, notificationPermission]);

  const handleLogout = async () => {
    await signOut(auth);
    navigate('/login');
  };

  const showNotifBanner = useMemo(
    () => notificationPermission === 'default' && 'Notification' in window,
    [notificationPermission]
  );

  return (
    <div className={styles.dashboardContainer}>
      <header className={styles.header}>
        <div>
          <h1>Welcome, {userName}</h1>
          <p>Your personal space to connect, reflect, and grow.</p>
        </div>
        <button className={styles.logoutBtn} onClick={handleLogout}>Logout</button>
      </header>

      <div className={styles.overviewCards}>
        <div className={styles.card} onClick={() => navigate('/dashboard/messages')}>
          <h3>💬 Join Chatrooms</h3>
          <p>Connect with the community</p>
        </div>
        <div className={styles.card} onClick={() => navigate('/dashboard/find-therapists')}>
          <h3>🧑‍⚕️ Find Therapists</h3>
          <p>Book a private session</p>
        </div>
        <div className={styles.card} onClick={() => navigate('/dashboard/journal')}>
          <h3>📔 My Journal</h3>
          <p>Write and reflect</p>
        </div>
        <div className={styles.card} onClick={() => navigate('/dashboard/appointments')}>
          <h3>📅 My Appointments</h3>
          <p>View and manage sessions</p>
        </div>
      </div>

      {showNotifBanner && (
        <div className={styles.notificationBanner}>
          <div className={styles.notificationContent}>
            <span>🔔 Enable notifications to get reminded about upcoming therapy sessions</span>
            <button onClick={requestNotifications} className={styles.enableBtn}>
              Enable Notifications
            </button>
          </div>
        </div>
      )}

      <section className={styles.recentSection}>
        <div className={styles.recentContent}>
          <div className={styles.contentWrapper}>
            {loading && (
              <div className={styles.loadingBlock}>
                <p>Loading your dashboard…</p>
              </div>
            )}

            {!loading && appointmentReminders.length > 0 && (
              <div className={styles.remindersSection}>
                <h2>🔔 Upcoming Appointments (next 24h)</h2>

                <div className={styles.remindersList}>
                  {appointmentReminders.map((reminder) => (
                    <div
                      key={reminder.id}
                      className={`${styles.reminderCard} ${reminder.hoursUntil <= 2 ? styles.urgent : ''}`}
                    >
                      <div className={styles.reminderTime}>
                        <strong>In {reminder.timeUntil}</strong>
                      </div>

                      <div className={styles.reminderDetails}>
                        <p>{reminder.date} at {reminder.time}</p>
                        <small>with your therapist</small>
                      </div>

                      <div className={styles.reminderActions}>
                        <button
                          onClick={() => navigate('/dashboard/appointments')}
                          className={styles.viewBtn}
                        >
                          View Details
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {!loading && upcomingAppointments.length > 0 && (
              <div className={styles.upcomingSection}>
                <h2>📅 All Upcoming Sessions</h2>

                <div className={styles.upcomingList}>
                  {upcomingAppointments.map((appt) => {
                    const apptDT = parseApptDateTime(appt.date, appt.time);
                    const now = new Date();
                    const timeLabel = apptDT ? getRelativeLabel(apptDT, now) : '';

                    return (
                      <div key={appt.id} className={styles.upcomingCard}>
                        <div className={styles.upcomingTime}>
                          <strong>{timeLabel}</strong>
                        </div>

                        <div className={styles.upcomingDetails}>
                          <p>{appt.date} at {appt.time}</p>
                          <small>with your therapist</small>
                        </div>

                        <div className={styles.upcomingStatus}>
                          <span className={`${styles.statusBadge} ${styles[appt.status]}`}>
                            {appt.status}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {!loading && (
              <>
                <div className={styles.recentMessagesSection}>
                  <h2>Recent Messages</h2>
                  {recentMessages.length > 0 ? (
                    <ul>
                      {recentMessages.map((msg, i) => (
                        <li key={i}>
                          <strong>{msg.sender || 'Anonymous'}:</strong> {msg.text || ''}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p>No recent messages yet.</p>
                  )}
                </div>

                <div className={styles.recentJournalSection}>
                  <h2>Recent Journal Entries</h2>
                  {recentJournal.length > 0 ? (
                    <ul>
                      {recentJournal.map((entry, i) => (
                        <li key={i}>
                          <strong>{entry.title || 'Untitled'}</strong>
                          {' — '}
                          {(entry.content || '').slice(0, 50)}
                          {(entry.content || '').length > 50 ? '…' : ''}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p>No recent journal entries yet.</p>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};

export default Dashboard;
