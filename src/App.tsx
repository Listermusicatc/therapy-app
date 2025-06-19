import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
// import Landing from './pages/Landing';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Chatrooms from './pages/Chatrooms';
import Therapists from './pages/Therapists';
import VideoSession from './pages/VideoSession';
import Appointments from './pages/Appointments';
import Journal from './pages/Journal';
import Booking from './pages/Booking';
import TherapistDashboard from './pages/TherapistDashboard';

function App() {
  return (
    <Router>
      <Routes>
        {/* <Route path="/" element={<Landing />} /> */}
        <Route path="/login" element={<Login />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/chatrooms" element={<Chatrooms />} />
        <Route path="/therapists" element={<Therapists />} />
        <Route path="/videoSession" element={<VideoSession />} />
        <Route path="/appointments" element={<Appointments />} />
        <Route path="/journal" element={<Journal />} />
        <Route path="/book/:therapistId" element={<Booking />} />
        <Route path="/therapist/dashboard" element={<TherapistDashboard />} />
      </Routes>
    </Router>
  );
}

export default App;
