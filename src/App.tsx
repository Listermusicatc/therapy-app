import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Chatrooms from './pages/Chatrooms';
import Therapists from './pages/Therapists';
import Journal from './pages/Journal';
import VideoSession from './pages/VideoSession';
import Appointments from './pages/Appointments';
import Booking from './pages/Booking';
import AuthWrapper from './components/AuthWrapper';

// Therapist-specific pages
import TherapistDashboard from './therapist/TherapistDashboard';
import ProfileSetup from './therapist/TherapistProfileSetup';

function App() {
  return (
    <Router>
      <Routes>
        {/* Client routes */}
        <Route path="/login" element={<Login />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/chatrooms" element={<Chatrooms />} />
        <Route path="/therapists" element={<Therapists />} />
        <Route path="/journal" element={<Journal />} />
        <Route path="/appointments" element={<Appointments />} />
        <Route path="/video-session" element={<VideoSession />} />

        {/* Booking route with auth protection */}
        <Route
          path="/booking/:therapistId"
          element={
            <AuthWrapper>
              <Booking />
            </AuthWrapper>
          }
        />

        {/* Therapist routes */}
        <Route path="/therapist/dashboard" element={<TherapistDashboard />} />
        <Route path="/therapist/profile-setup" element={<ProfileSetup />} />

        {/* Default route */}
        <Route path="*" element={<Login />} />
      </Routes>
    </Router>
  );
}

export default App;
