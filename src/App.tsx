import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Chatrooms from './pages/Chatrooms';
import Therapists from './pages/Therapists';
import Journal from './pages/Journal';
import Appointments from './pages/Appointments';
import Booking from './pages/Booking';
import AuthWrapper from './components/AuthWrapper';
import RoleGuard from './components/RoleGuard';
import { ToastProvider } from './context/ToastContext';
import Toasts from './components/Toast';
import { RoleProvider, Role } from './context/RoleContext';

// Lazy-loaded heavy pages
const VideoSession = lazy(() => import('./pages/VideoSession'));
const TherapistDashboard = lazy(() => import('./therapist/TherapistDashboard'));
const ProfileSetup = lazy(() => import('./therapist/TherapistProfileSetup'));
const TherapistAvailability = lazy(() => import('./therapist/TherapistAvailability'));

function App() {
  return (
    <ToastProvider>
      <RoleProvider>
        <Router>
          <Suspense fallback={<div>Loading...</div>}>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/video-session" element={<VideoSession />} />

              {/* Public booking (requires auth) */}
              <Route path="/booking/:therapistId" element={<AuthWrapper><Booking /></AuthWrapper>} />

              {/* Client route tree (allows unauthenticated 'user' as well) */}
              <Route path="/dashboard" element={<RoleGuard allowedRole={Role.Client} />}>
                <Route index element={<Dashboard />} />
                <Route path="messages" element={<Chatrooms />} />
                <Route path="journal" element={<Journal />} />
                <Route path="find-therapists" element={<Therapists />} />
                <Route path="appointments" element={<Appointments />} />
              </Route>

              {/* Therapist route tree */}
              <Route path="/therapist" element={<RoleGuard allowedRole={Role.Therapist} />}>
                <Route index element={<TherapistDashboard />} />
                <Route path="appointments" element={<TherapistDashboard />} />
                <Route path="availability" element={<TherapistAvailability />} />
                <Route path="messages" element={<Chatrooms />} />
                <Route path="profile" element={<ProfileSetup />} />
              </Route>

              {/* Fallback */}
              <Route path="*" element={<Navigate to="/login" replace />} />
            </Routes>
          </Suspense>
        </Router>
        <Toasts />
      </RoleProvider>
    </ToastProvider>
  );
}

export default App;
