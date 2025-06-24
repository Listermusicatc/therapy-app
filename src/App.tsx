import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';

// Client Pages
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Chatrooms from './pages/Chatrooms';
import Therapists from './pages/Therapists';
import VideoSession from './pages/VideoSession';
import Appointments from './pages/Appointments';
import Journal from './pages/Journal';
import Booking from './pages/Booking';

// Therapist Pages
import TherapistDashboard from './therapist/TherapistDashboard';
import TherapistSignup from './therapist/TherapistSignup';

// Route Protection
import ProtectedTherapistRoute from './routes/ProtectedTherapistRoute';
import TherapistProfileSetup from './therapist/TherapistProfileSetup';

function App() {
  return (
    <Router>
      <Routes>
        {/* Public / Client Routes */}
        <Route path="/login" element={<Login />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/chatrooms" element={<Chatrooms />} />
        <Route path="/therapists" element={<Therapists />} />
        <Route path="/videoSession" element={<VideoSession />} />
        <Route path="/appointments" element={<Appointments />} />
        <Route path="/journal" element={<Journal />} />
        <Route path="/book/:therapistId" element={<Booking />} />

        {/* Therapist Routes */}
        <Route path="/therapist/signup" element={<TherapistSignup />} />
        <Route path="/therapist/profile-setup" element={<TherapistProfileSetup />} />
        <Route
          path="/therapist/dashboard"
          element={
            <ProtectedTherapistRoute>
              <TherapistDashboard />
            </ProtectedTherapistRoute>
          }
        />

        {/* Fallback Route */}
        <Route path="*" element={<p>404 - Page Not Found</p>} />
      </Routes>
    </Router>
  );
}

export default App;
