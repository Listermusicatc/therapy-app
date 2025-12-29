import React, { useEffect, useState } from 'react';
import { auth, db } from '../firebase';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { collection, doc, getDoc, getDocs, query, orderBy, limit, where, updateDoc } from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import styles from '../styles/Dashboard.module.scss';
import { useToast } from '../context/ToastContext';

const Dashboard: React.FC = () => {
  const [userName, setUserName] = useState('');
  const [recentMessages, setRecentMessages] = useState<any[]>([]);
  const [recentJournal, setRecentJournal] = useState<any[]>([]);
  const [upcomingAppointments, setUpcomingAppointments] = useState<any[]>([]);
  const [appointmentReminders, setAppointmentReminders] = useState<any[]>([]);
  const navigate = useNavigate();
  const toast = useToast();
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission>('default');

  useEffect(() => {
    // Request notification permission
    if ('Notification' in window) {
      setNotificationPermission(Notification.permission);
      if (Notification.permission === 'default') {
        Notification.requestPermission().then(permission => {
          setNotificationPermission(permission);
        });
      }
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        const userRef = doc(db, 'users', user.uid);
        const snap = await getDoc(userRef);
        setUserName(snap.exists() ? snap.data().name || user.email : user.email);

        // Recent messages
        const msgQuery = query(
          collection(db, 'chatrooms', 'general', 'messages'),
          orderBy('timestamp', 'desc'),
          limit(3)
        );
        const msgSnap = await getDocs(msgQuery);
        setRecentMessages(msgSnap.docs.map(doc => doc.data()));

        // Recent journal entries
        const journalQuery = query(
          collection(db, 'users', user.uid, 'journal'),
          orderBy('createdAt', 'desc'),
          limit(2)
        );
        const journalSnap = await getDocs(journalQuery);
        setRecentJournal(journalSnap.docs.map(doc => doc.data()));

        // Check for past appointments and mark as cancelled
        const apptQueryAll = query(
          collection(db, 'appointments'),
          where('userId', '==', user.uid)
        );
        const apptSnap = await getDocs(apptQueryAll);
        const now = new Date();
        for (const docSnap of apptSnap.docs) {
          const appt = docSnap.data() as any;
          if ((appt.status === 'pending' || appt.status === 'confirmed') && appt.date && appt.time) {
            const apptDateTime = new Date(`${appt.date} ${appt.time}`);
            if (apptDateTime < now) {
              try {
                const apptRef = doc(db, 'appointments', docSnap.id);
                await updateDoc(apptRef, { status: 'cancelled' });
              } catch (err) {
                console.error('Failed to cancel past appointment', err);
              }
            }
          }
        }

        // Fetch upcoming appointments for reminders
        const upcomingQuery = query(
          collection(db, 'appointments'),
          where('userId', '==', user.uid),
          where('status', 'in', ['pending', 'confirmed'])
        );
        const upcomingSnap = await getDocs(upcomingQuery);
        const upcoming = upcomingSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));

        // Filter and sort upcoming appointments
        const currentTime = new Date();
        const futureAppointments = upcoming
          .filter((appt: any) => {
            if (!appt.date || !appt.time) return false;
            const apptDateTime = new Date(`${appt.date}T${appt.time}`);
            return apptDateTime > currentTime;
          })
          .sort((a: any, b: any) => {
            const dateA = new Date(`${a.date}T${a.time}`);
            const dateB = new Date(`${b.date}T${b.time}`);
            return dateA.getTime() - dateB.getTime();
          })
          .slice(0, 5); // Show next 5 upcoming appointments

        setUpcomingAppointments(futureAppointments);

        // Set up reminders for appointments coming up soon
        const reminders = futureAppointments
          .map((appt: any) => {
            const apptDateTime = new Date(`${appt.date}T${appt.time}`);
            const timeDiff = apptDateTime.getTime() - currentTime.getTime();
            const hoursDiff = timeDiff / (1000 * 60 * 60);

            if (hoursDiff <= 24 && hoursDiff > 0) {
              return {
                ...appt,
                hoursUntil: Math.round(hoursDiff * 10) / 10,
                timeUntil: hoursDiff < 1 ?
                  `${Math.round(hoursDiff * 60)} minutes` :
                  `${Math.round(hoursDiff * 10) / 10} hours`
              };
            }
            return null;
          })
          .filter(Boolean);

        setAppointmentReminders(reminders);

        // Show toast notifications for very upcoming appointments
        reminders.forEach((reminder: any) => {
          if (reminder.hoursUntil <= 2) {
            toast.push({
              message: `Appointment in ${reminder.timeUntil} with your therapist`,
              type: 'info'
            });

            // Show browser notification if permission granted
            if (notificationPermission === 'granted' && reminder.hoursUntil <= 1) {
              new Notification('Upcoming Therapy Session', {
                body: `Your appointment starts in ${reminder.timeUntil}`,
                icon: '/favicon.ico',
                tag: `appointment-${reminder.id}`
              });
            }
          }
        });
      } else {
        setUserName('Guest');
        // No data fetching for guests
      }
    });

    return () => {
      unsubscribe();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate, toast]);

  const handleLogout = async () => {
    await signOut(auth);
    navigate('/login');
  };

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

        {notificationPermission === 'default' && (
          <div className={styles.notificationBanner}>
            <div className={styles.notificationContent}>
              <span>🔔 Enable notifications to get reminded about your upcoming therapy sessions</span>
              <button
                onClick={() => {
                  if ('Notification' in window) {
                    Notification.requestPermission().then(permission => {
                      setNotificationPermission(permission);
                      if (permission === 'granted') {
                        toast.push({ message: 'Notifications enabled!', type: 'success' });
                      }
                    });
                  }
                }}
                className={styles.enableBtn}
              >
                Enable Notifications
              </button>
            </div>
          </div>
        )}

        <section className={styles.recentSection}>
          <div className={styles.recentContent}>
            <div className={styles.contentWrapper}>
              {appointmentReminders.length > 0 && (
                <div className={styles.remindersSection}>
                  <h2>🔔 Upcoming Appointments</h2>
                  <div className={styles.remindersList}>
                    {appointmentReminders.map((reminder: any) => (
                      <div key={reminder.id} className={`${styles.reminderCard} ${reminder.hoursUntil <= 2 ? styles.urgent : ''}`}>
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

              {upcomingAppointments.length > 0 && (
                <div className={styles.upcomingSection}>
                  <h2>📅 All Upcoming Sessions</h2>
                  <div className={styles.upcomingList}>
                    {upcomingAppointments.map((appt: any) => {
                      const apptDateTime = new Date(`${appt.date}T${appt.time}`);
                      const now = new Date();
                      const timeDiff = apptDateTime.getTime() - now.getTime();
                      const daysDiff = Math.floor(timeDiff / (1000 * 60 * 60 * 24));
                      const hoursDiff = Math.floor((timeDiff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));

                      let timeLabel = '';
                      if (daysDiff > 0) {
                        timeLabel = `In ${daysDiff} day${daysDiff > 1 ? 's' : ''}`;
                      } else if (hoursDiff > 0) {
                        timeLabel = `In ${hoursDiff} hour${hoursDiff > 1 ? 's' : ''}`;
                      } else {
                        timeLabel = 'Today';
                      }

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

              <div className={styles.recentMessagesSection}>
                <h2>Recent Messages</h2>
                <ul>
                  {recentMessages.length > 0 ? recentMessages.map((msg, i) => (
                    <li key={i}>
                      <strong>{msg.sender || 'Anonymous'}:</strong> {msg.text}
                    </li>
                  )) : <p>No recent messages yet.</p>}
                </ul>
              </div>

              <div className={styles.recentJournalSection}>
                <h2>Recent Journal Entries</h2>
                <ul>
                  {recentJournal.length > 0 ? recentJournal.map((entry, i) => (
                    <li key={i}>
                      <strong>{entry.title || 'Untitled'}</strong> — {entry.content?.slice(0, 50)}...
                    </li>
                  )) : <p>No recent journal entries yet.</p>}
                </ul>
              </div>
            </div>
          </div>
        </section>
      </div>
  );
};

export default Dashboard;
