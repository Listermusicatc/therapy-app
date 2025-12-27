import { BrowserRouter as Router, Routes, Route, Routes as InnerRoutes, Route as InnerRoute, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Chatrooms from './pages/Chatrooms';
import Therapists from './pages/Therapists';
import Journal from './pages/Journal';
import VideoSession from './pages/VideoSession';
import Appointments from './pages/Appointments';
import Booking from './pages/Booking';
import AuthWrapper from './components/AuthWrapper';
import RoleGuard from './components/RoleGuard';

// Therapist-specific pages
import TherapistDashboard from './therapist/TherapistDashboard';
import ProfileSetup from './therapist/TherapistProfileSetup';
import TherapistAvailability from './therapist/TherapistAvailability';

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/video-session" element={<VideoSession />} />

        {/* Public booking (requires auth) */}
        <Route
          path="/booking/:therapistId"
          element={
            <AuthWrapper>
              <Booking />
            </AuthWrapper>
          }
        />

        {/* Client route tree */}
        <Route
          path="/dashboard/*"
          element={
            <RoleGuard allowedRole="client">
              <InnerRoutes>
                <InnerRoute index element={<Dashboard />} />
                <InnerRoute path="messages" element={<Chatrooms />} />
                <InnerRoute path="journal" element={<Journal />} />
                <InnerRoute path="find-therapists" element={<Therapists />} />
                <InnerRoute path="appointments" element={<Appointments />} />
              </InnerRoutes>
            </RoleGuard>
          }
        />

        {/* Therapist route tree */}
        <Route
          path="/therapist/*"
          element={
            <RoleGuard allowedRole="therapist">
              <InnerRoutes>
                <InnerRoute index element={<TherapistDashboard />} />
                <InnerRoute path="appointments" element={<TherapistDashboard />} />
                <InnerRoute path="availability" element={<TherapistAvailability />} />
                <InnerRoute path="messages" element={<Chatrooms />} />
                <InnerRoute path="profile" element={<ProfileSetup />} />
              </InnerRoutes>
            </RoleGuard>
          }
        />

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </Router>
  );
}

export default App;
