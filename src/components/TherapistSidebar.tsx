import React, { useMemo, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import styles from '../styles/TherapistSidebar.module.scss';

type NavItem = {
  to: string;
  label: string;
  icon: string;
  badge?: number;
};

const TherapistSidebar = () => {
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);

  // Placeholder counts
  const upcomingAppointments = 2;
  const unreadMessages = 1;

  const navItems: NavItem[] = useMemo(
    () => [
      { to: '/therapist', label: 'Dashboard', icon: '🏠' },
      { to: '/therapist/appointments', label: 'Appointments', icon: '📅', badge: upcomingAppointments },
      { to: '/therapist/availability', label: 'Availability', icon: '🕒' },
      { to: '/therapist/messages', label: 'Messages', icon: '💬', badge: unreadMessages },
      { to: '/therapist/profile', label: 'Profile', icon: '👤' },
    ],
    [upcomingAppointments, unreadMessages]
  );

  const pageTitle = useMemo(() => {
    if (location.pathname.includes('/appointments')) return 'Appointments';
    if (location.pathname.includes('/availability')) return 'Availability';
    if (location.pathname.includes('/messages')) return 'Messages';
    if (location.pathname.includes('/profile')) return 'Profile';
    return 'Dashboard';
  }, [location.pathname]);

  return (
    <aside className={`${styles.sidebar} ${collapsed ? styles.collapsed : ''}`}>
      <div className={styles.top}>
        <div className={styles.brandRow}>
          <div className={styles.brand}>
            <span className={styles.logo}>🩺</span>
            <span className={styles.brandText}>TherapyApp</span>
          </div>

          <button
            type="button"
            className={styles.collapseBtn}
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand' : 'Collapse'}
          >
            {collapsed ? '➡️' : '⬅️'}
          </button>
        </div>

        {/* Today Card */}
        <div className={styles.todayCard}>
          <div className={styles.todayTop}>
            <span className={styles.todayTitle}>Today</span>
            <span className={styles.todayPill}>{pageTitle}</span>
          </div>

          {!collapsed && (
            <>
              <div className={styles.todayLine}>
                <span className={styles.muted}>Upcoming sessions:</span>
                <span className={styles.strong}>{upcomingAppointments}</span>
              </div>

              <div className={styles.todayLine}>
                <span className={styles.muted}>Unread messages:</span>
                <span className={styles.strong}>{unreadMessages}</span>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Nav */}
      <nav className={styles.nav} aria-label="Therapist dashboard navigation">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/therapist'}
            className={({ isActive }) =>
              `${styles.navItem} ${isActive ? styles.active : ''}`
            }
            title={collapsed ? item.label : undefined}
          >
            <span className={styles.icon}>{item.icon}</span>
            <span className={styles.label}>{item.label}</span>

            {!!item.badge && item.badge > 0 && (
              <span className={styles.badge}>{item.badge}</span>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Footer */}
      <div className={styles.footer}>
        <div className={styles.profile}>
          <div className={styles.avatar}>T</div>

          <div className={styles.profileMeta}>
            <div className={styles.profileTopLine}>
              <div className={styles.profileName}>Therapist</div>
              <span className={styles.planPill}>Pro</span>
            </div>
            <div className={styles.profileSub}>Professional account</div>
          </div>
        </div>

        <NavLink to="/therapist/profile" className={styles.settingsBtn}>
          <span className={styles.settingsIcon}>⚙️</span>
          <span>Settings</span>
        </NavLink>
      </div>
    </aside>
  );
};

export default TherapistSidebar;
