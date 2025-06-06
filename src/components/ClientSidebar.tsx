import React from 'react';
import { useNavigate } from 'react-router-dom';
import styles from '../styles/ClientSidebar.module.scss';

const ClientSidebar = () => {
  const navigate = useNavigate();

  return (
    <aside className={styles.sidebar}>
      <h2>TherapyApp</h2>
      <ul>
        <li onClick={() => navigate('/dashboard')}>🏠 Dashboard</li>
        <li onClick={() => navigate('/chatrooms')}>💬 Chatrooms</li>
        <li onClick={() => navigate('/therapists')}>🧑‍⚕️ Therapists</li>
        <li onClick={() => navigate('/journal')}>📔 Journal</li>
      </ul>
    </aside>
  );
};

export default ClientSidebar;
