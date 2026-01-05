import React, { useMemo, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import styles from "../styles/ClientSidebar.module.scss";

type NavItem = {
  to: string;
  label: string;
  icon: string;
  badge?: number;
};

const ClientSidebar = () => {
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);

  // Placeholder counts (swap with real data later)
  const unreadMessages = 3;
  const upcomingAppointments = 1;

  const navItems: NavItem[] = useMemo(
    () => [
      { to: "/dashboard", label: "Dashboard", icon: "🏠" },
      {
        to: "/dashboard/appointments",
        label: "Appointments",
        icon: "📅",
        badge: upcomingAppointments,
      },
      {
        to: "/dashboard/messages",
        label: "Chatrooms",
        icon: "💬",
        badge: unreadMessages,
      },
      { to: "/dashboard/find-therapists", label: "Therapists", icon: "🧑‍⚕️" },
      { to: "/dashboard/journal", label: "Journal", icon: "📔" },
    ],
    [unreadMessages, upcomingAppointments]
  );

  const pageTitle = useMemo(() => {
    if (location.pathname.includes("/appointments")) return "Appointments";
    if (location.pathname.includes("/messages")) return "Messages";
    if (location.pathname.includes("/find-therapists")) return "Therapists";
    if (location.pathname.includes("/journal")) return "Journal";
    return "Dashboard";
  }, [location.pathname]);

  return (
    <aside className={`${styles.sidebar} ${collapsed ? styles.collapsed : ""}`}>
      <div className={styles.top}>
        <div className={styles.brandRow}>
          <div className={styles.brand}>
            <span className={styles.logo}>🫧</span>
            <span className={styles.brandText}>TherapyApp</span>
          </div>

          <button
            type="button"
            className={styles.collapseBtn}
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand" : "Collapse"}
          >
            {collapsed ? "➡️" : "⬅️"}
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
                <span className={styles.muted}>Next session:</span>
                <span className={styles.strong}>—</span>
              </div>

              <div className={styles.todayLine}>
                <span className={styles.muted}>Mood check:</span>
                <span className={styles.strong}>🙂</span>
              </div>

              <div className={styles.quickActions}>
                <NavLink to="/dashboard/journal" className={styles.quickBtn}>
                  ✍️ Write
                </NavLink>
                <NavLink to="/dashboard/appointments" className={styles.quickBtnAlt}>
                  📅 Book
                </NavLink>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Nav */}
      <nav className={styles.nav} aria-label="Client dashboard navigation">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === "/dashboard"}
            className={({ isActive }) =>
              `${styles.navItem} ${isActive ? styles.active : ""}`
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
          <div className={styles.avatar}>A</div>

          <div className={styles.profileMeta}>
            <div className={styles.profileTopLine}>
              <div className={styles.profileName}>Client</div>
              <span className={styles.planPill}>Free</span>
            </div>
            <div className={styles.profileSub}>Client account</div>
          </div>
        </div>

        <NavLink to="/dashboard/settings" className={styles.settingsBtn}>
          <span className={styles.settingsIcon}>⚙️</span>
          <span>Settings</span>
        </NavLink>
      </div>
    </aside>
  );
};

export default ClientSidebar;
