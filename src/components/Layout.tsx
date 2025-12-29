import React from 'react';
import { Outlet } from 'react-router-dom';
import { useRole } from '../context/RoleContext';
import ClientSidebar from './ClientSidebar';
import TherapistSidebar from './TherapistSidebar';
import styles from '../styles/Layout.module.scss';

const Layout = () => {
  const { role, loading } = useRole();

  if (loading || role === null) {
    return (
      <div className={styles.spinnerContainer}>
        <div className={styles.loader}></div>
      </div>
    );
  }

  return (
    <div className={styles.layout}>
      {role === 'therapist' ? <TherapistSidebar /> : <ClientSidebar />}
      <main className={styles.main}><Outlet /></main>
    </div>
  );
};

export default Layout;
