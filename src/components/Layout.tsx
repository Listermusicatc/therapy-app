import React from 'react';
import { useNavigate } from 'react-router-dom';
import styles from '../styles/Layout.module.scss';

type LayoutProps = {
  children: React.ReactNode;
  sidebarContent?: React.ReactNode;
  topBarContent?: React.ReactNode;
};

const Layout: React.FC<LayoutProps> = ({ children, sidebarContent, topBarContent }) => {
  const navigate = useNavigate();

  return (
    <div className={styles.layout}>
      <aside className={styles.sidebar}>
        {sidebarContent ?? (
          <>
            <h2>TherapyApp</h2>
            <ul>
              <li onClick={() => navigate('/dashboard')}>🏠 Dashboard</li>
              <li onClick={() => navigate('/chatrooms')}>💬 Chatrooms</li>
              <li onClick={() => navigate('/therapists')}>🧑‍⚕️ Therapists</li>
              <li onClick={() => navigate('/journal')}>📔 Journal</li>
            </ul>
          </>
        )}
      </aside>

      <main className={styles.main}>
        <header className={styles.topbar}>
          {topBarContent ?? <span>Welcome back</span>}
        </header>

        <section className={styles.content}>
          {children}
        </section>
      </main>
    </div>
  );
};

export default Layout;
