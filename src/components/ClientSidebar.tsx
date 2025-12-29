import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import styles from '../styles/ClientSidebar.module.scss';

const ClientSidebar = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const isActive = (path: string) => location.pathname === path || (path !== '/dashboard' && location.pathname.startsWith(path));

  return (
    <aside className={styles.sidebar}>
      <h2>TherapyApp</h2>
      <ul>
        <li className={isActive('/dashboard') && !location.pathname.includes('/dashboard/') ? styles.active : ''} onClick={() => navigate('/dashboard')}>🏠 Dashboard</li>
        <li className={isActive('/dashboard/appointments') ? styles.active : ''} onClick={() => navigate('/dashboard/appointments')}>📅 Appointments</li>
        <li className={isActive('/dashboard/messages') ? styles.active : ''} onClick={() => navigate('/dashboard/messages')}>💬 Chatrooms</li>
        <li className={isActive('/dashboard/find-therapists') ? styles.active : ''} onClick={() => navigate('/dashboard/find-therapists')}>🧑‍⚕️ Therapists</li>
        <li className={isActive('/dashboard/journal') ? styles.active : ''} onClick={() => navigate('/dashboard/journal')}>📔 Journal</li>
      </ul>
    </aside>
  );
};

export default ClientSidebar;
