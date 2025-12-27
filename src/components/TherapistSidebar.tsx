import React from 'react';
import { useNavigate } from 'react-router-dom';
import styles from '../styles/TherapistSidebar.module.scss';

const TherapistSidebar = () => {
  const navigate = useNavigate();

  return (
    <aside className={styles.sidebar}>
      <h2>TherapyApp</h2>
      <ul>
        <li onClick={() => navigate('/therapist')}>🏠 Dashboard</li>
        <li onClick={() => navigate('/therapist/appointments')}>📅 Appointments</li>
        <li onClick={() => navigate('/therapist/availability')}>🕒 Availability</li>
        <li onClick={() => navigate('/therapist/appointments')}>👥 Clients</li>
      </ul>
    </aside>
  );
};

export default TherapistSidebar;
