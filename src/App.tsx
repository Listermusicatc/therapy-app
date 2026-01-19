import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Chatrooms from './pages/Chatrooms';
import Therapists from './pages/Therapists';
import Journal from './pages/Journal';
import Appointments from './pages/Appointments';
import Booking from './pages/Booking';
import CalendarCallback from './pages/CalendarCallback';
import Settings from './pages/Settings';
import AuthWrapper from './components/AuthWrapper';
import RoleGuard from './components/RoleGuard';
import { ToastProvider, useToast } from './context/ToastContext';
import Toasts from './components/Toast';
import { RoleProvider, Role } from './context/RoleContext';
import { seedTestData } from './utils/seedTestData';
import { auth, db } from './firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import GlobalJoinPrompt from './components/GlobalJoinPrompt';
import Layout from './components/Layout';

// Global Appointment Listener Component
const GlobalAppointmentListener = () => {
  const toast = useToast();

  useEffect(() => {
    let unsubscribe: (() => void) | null = null;

    const authUnsub = onAuthStateChanged(auth, (user) => {
      if (user) {
        // Listen for appointment start events for this user
        const apptQuery = query(
          collection(db, 'appointments'),
          where('userId', '==', user.uid),
          where('status', '==', 'started')
        );

        unsubscribe = onSnapshot(apptQuery, (snap) => {
          if (!snap.empty) {
            const docSnap = snap.docs[0];
            const data = docSnap.data();
            const startedAt = data.startedAt?.toDate();
            const now = new Date();
            const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);

            // Only show notification if session started within last hour
            if (startedAt && startedAt > oneHourAgo) {
              const token = data.roomToken || '';
              const room = token || `therapy-${docSnap.id}`;
              const apptId = docSnap.id;

              // Check if we have already prompted for this appointment in this session
              const promptedKey = `prompted-${apptId}`;
              if (!sessionStorage.getItem(promptedKey)) {
                // Mark as prompted
                sessionStorage.setItem(promptedKey, 'true');

                toast.push({
                  message: 'Your therapist started a session — join now!',
                  type: 'info'
                });

                // Store join info in sessionStorage for cross-page access
                sessionStorage.setItem('pendingJoin', JSON.stringify({
                  room,
                  apptId,
                  timestamp: Date.now()
                }));
              }
            }
          }
        });
      } else {
        if (unsubscribe) unsubscribe();
      }
    });

    return () => {
      authUnsub();
      if (unsubscribe) unsubscribe();
    };
  }, [toast]);

  return null;
};

// Lazy-loaded heavy pages
const VideoSession = lazy(() => import('./pages/VideoSession'));
const TherapistDashboard = lazy(() => import('./therapist/TherapistDashboard'));
const ProfileSetup = lazy(() => import('./therapist/TherapistProfileSetup'));
const TherapistAvailability = lazy(() => import('./therapist/TherapistAvailability'));
const TherapistBooking = lazy(() => import('./pages/TherapistBooking'));

function App() {
  useEffect(() => {
    // Seed test data on app start
    seedTestData();
  }, []);

  return (
    <ToastProvider>
      <GlobalAppointmentListener />
      <RoleProvider>
        <Router>
          <Suspense fallback={<div>Loading...</div>}>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/video-session" element={<VideoSession />} />
              <Route path="/calendar-callback" element={<CalendarCallback />} />

              {/* Public booking (requires auth) */}
              <Route path="/booking/:therapistId" element={<AuthWrapper><Booking /></AuthWrapper>} />
              <Route path="/therapist/:therapistId" element={<AuthWrapper><TherapistBooking /></AuthWrapper>} />

              {/* Client route tree (allows unauthenticated 'user' as well) */}
              <Route path="/dashboard" element={<RoleGuard allowedRole={Role.Client} />}>
                <Route element={<Layout />}>
                  <Route index element={<Dashboard />} />
                  <Route path="appointments" element={<Appointments />} />
                  <Route path="messages" element={<Chatrooms />} />
                  <Route path="journal" element={<Journal />} />
                  <Route path="find-therapists" element={<Therapists />} />
                  <Route path="settings" element={<Settings />} />
                </Route>
              </Route>

              {/* Therapist route tree */}
              <Route path="/therapist" element={<RoleGuard allowedRole={Role.Therapist} />}>
                <Route element={<Layout />}>
                  <Route index element={<TherapistDashboard />} />
                  <Route path="appointments" element={<TherapistDashboard />} />
                  <Route path="availability" element={<TherapistAvailability />} />
                  <Route path="messages" element={<Chatrooms />} />
                  <Route path="profile" element={<ProfileSetup />} />
                </Route>
              </Route>

              {/* Fallback */}
              <Route path="*" element={<Navigate to="/login" replace />} />
            </Routes>
            <GlobalJoinPrompt />
          </Suspense>
        </Router>
        <Toasts />
      </RoleProvider>
    </ToastProvider>
  );
}

export default App;
