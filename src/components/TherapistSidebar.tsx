import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import styles from '../styles/TherapistSidebar.module.scss';

const TherapistSidebar = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const isActive = (path: string) => location.pathname === path || (path !== '/therapist' && location.pathname.startsWith(path));

  return (
    <aside className={styles.sidebar}>
      <h2>TherapyApp</h2>
      <ul>
        <li className={isActive('/therapist') && !location.pathname.includes('/therapist/') ? styles.active : ''} onClick={() => navigate('/therapist')}>🏠 Dashboard</li>
        <li className={isActive('/therapist/appointments') ? styles.active : ''} onClick={() => navigate('/therapist/appointments')}>📅 Appointments</li>
        <li className={isActive('/therapist/availability') ? styles.active : ''} onClick={() => navigate('/therapist/availability')}>🕒 Availability</li>
        <li className={isActive('/therapist/appointments') ? styles.active : ''} onClick={() => navigate('/therapist/appointments')}>👥 Clients</li>
        <li className={isActive('/therapist/messages') ? styles.active : ''} onClick={() => navigate('/therapist/messages')}>💬 Messages</li>
        <li className={isActive('/therapist/profile') ? styles.active : ''} onClick={() => navigate('/therapist/profile')}>👤 Profile</li>
      </ul>
    </aside>
  );
};

export default TherapistSidebar;
