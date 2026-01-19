import React, { useEffect, useState } from 'react';
import { auth, db } from '../firebase';
import { onAuthStateChanged, signOut, updateProfile, updateEmail, deleteUser, reauthenticateWithCredential, EmailAuthProvider } from 'firebase/auth';
import { doc, getDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import styles from '../styles/Settings.module.scss';
import { useToast } from '../context/ToastContext';
import { useTheme } from '../context/ThemeContext';

type UserSettings = {
  displayName?: string;
  email?: string;
  phone?: string;
  bio?: string;
  notificationsEnabled?: boolean;
  emailNotifications?: boolean;
};

const Settings = () => {
  const [settings, setSettings] = useState<UserSettings>({
    notificationsEnabled: true,
    emailNotifications: true,
  });
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [showPasswordChange, setShowPasswordChange] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const navigate = useNavigate();
  const toast = useToast();
  const { theme, setTheme } = useTheme();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        navigate('/login');
        return;
      }

      try {
        // Get user profile from Firestore
        const userDocRef = doc(db, 'users', user.uid);
        const userDoc = await getDoc(userDocRef);

        const userData = userDoc.data() || {};
        setSettings({
          displayName: user.displayName || '',
          email: user.email || '',
          phone: userData.phone || '',
          bio: userData.bio || '',
          notificationsEnabled: userData.notificationsEnabled !== false,
          emailNotifications: userData.emailNotifications !== false,
        });
      } catch (error) {
        console.error('Error loading settings:', error);
        toast.push({ message: 'Failed to load settings', type: 'error' });
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, [navigate, toast]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setSettings((prev) => ({ ...prev, [name]: value }));
  };

  const handleToggle = (setting: keyof UserSettings) => {
    setSettings((prev) => ({
      ...prev,
      [setting]: !prev[setting],
    }));
  };

  const handleSaveSettings = async () => {
    if (!auth.currentUser) return;

    setIsSaving(true);
    try {
      // Update Auth profile
      if (settings.displayName) {
        await updateProfile(auth.currentUser, {
          displayName: settings.displayName,
        });
      }

      // Update Firestore user document
      const userDocRef = doc(db, 'users', auth.currentUser.uid);
      await updateDoc(userDocRef, {
        phone: settings.phone || '',
        bio: settings.bio || '',
        notificationsEnabled: settings.notificationsEnabled,
        emailNotifications: settings.emailNotifications,
        updatedAt: new Date(),
      });

      toast.push({ message: 'Settings saved successfully!', type: 'success' });
    } catch (error) {
      console.error('Error saving settings:', error);
      toast.push({ message: 'Failed to save settings', type: 'error' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      toast.push({ message: 'Logged out successfully', type: 'success' });
      navigate('/login');
    } catch (error) {
      console.error('Error logging out:', error);
      toast.push({ message: 'Failed to logout', type: 'error' });
    }
  };

  const handleDeleteAccount = async () => {
    if (!auth.currentUser || !settings.email) {
      toast.push({ message: 'Error: User not found', type: 'error' });
      return;
    }

    if (!deletePassword) {
      toast.push({ message: 'Please enter your password to confirm deletion', type: 'error' });
      return;
    }

    setIsDeleting(true);
    try {
      // Reauthenticate user before deletion
      const credential = EmailAuthProvider.credential(settings.email, deletePassword);
      await reauthenticateWithCredential(auth.currentUser, credential);

      // Delete user data from Firestore
      const userDocRef = doc(db, 'users', auth.currentUser.uid);
      await deleteDoc(userDocRef);

      // Delete user from Firebase Auth
      await deleteUser(auth.currentUser);

      toast.push({ message: 'Account deleted successfully', type: 'success' });
      navigate('/login');
    } catch (error: any) {
      console.error('Error deleting account:', error);
      if (error.code === 'auth/wrong-password') {
        toast.push({ message: 'Incorrect password. Please try again.', type: 'error' });
      } else if (error.code === 'auth/invalid-credential') {
        toast.push({ message: 'Invalid credentials. Please try again.', type: 'error' });
      } else {
        toast.push({ message: 'Failed to delete account. Please try again.', type: 'error' });
      }
    } finally {
      setIsDeleting(false);
      setDeletePassword('');
    }
  };

  if (loading) {
    return (
      <div className={styles.settingsContainer}>
        <div className={styles.loader}>Loading settings...</div>
      </div>
    );
  }

  return (
    <div className={styles.settingsContainer}>
      <div className={styles.settingsWrapper}>
        <h1>Settings</h1>

        {/* Profile Section */}
        <section className={styles.settingsSection}>
          <h2>Profile Settings</h2>
          <div className={styles.settingsForm}>
            <div className={styles.formGroup}>
              <label htmlFor="displayName">Display Name</label>
              <input
                id="displayName"
                type="text"
                name="displayName"
                value={settings.displayName || ''}
                onChange={handleInputChange}
                placeholder="Your name"
              />
            </div>

            <div className={styles.formGroup}>
              <label htmlFor="email">Email</label>
              <input
                id="email"
                type="email"
                value={settings.email || ''}
                disabled
                className={styles.disabledInput}
              />
              <small>Contact support to change your email</small>
            </div>

            <div className={styles.formGroup}>
              <label htmlFor="phone">Phone Number</label>
              <input
                id="phone"
                type="tel"
                name="phone"
                value={settings.phone || ''}
                onChange={handleInputChange}
                placeholder="Your phone number"
              />
            </div>

            <div className={styles.formGroup}>
              <label htmlFor="bio">Bio</label>
              <textarea
                id="bio"
                name="bio"
                value={settings.bio || ''}
                onChange={handleInputChange}
                placeholder="Tell us about yourself"
                rows={4}
              />
            </div>
          </div>
        </section>

        {/* Notification Settings */}
        <section className={styles.settingsSection}>
          <h2>Notification Preferences</h2>
          <div className={styles.notificationSettings}>
            <div className={styles.toggleItem}>
              <div>
                <h3>Push Notifications</h3>
                <p>Receive notifications on your device</p>
              </div>
              <label className={styles.switch}>
                <input
                  type="checkbox"
                  checked={settings.notificationsEnabled || false}
                  onChange={() => handleToggle('notificationsEnabled')}
                />
                <span className={styles.slider}></span>
              </label>
            </div>

            <div className={styles.toggleItem}>
              <div>
                <h3>Email Notifications</h3>
                <p>Receive email updates about appointments and messages</p>
              </div>
              <label className={styles.switch}>
                <input
                  type="checkbox"
                  checked={settings.emailNotifications || false}
                  onChange={() => handleToggle('emailNotifications')}
                />
                <span className={styles.slider}></span>
              </label>
            </div>
          </div>
        </section>

        {/* Theme Settings Section */}
        <section className={styles.settingsSection}>
          <h2>Appearance</h2>
          <div className={styles.themeSettings}>
            <div className={styles.toggleItem}>
              <div>
                <h3>Dark Mode</h3>
                <p>Use dark theme for reduced eye strain</p>
              </div>
              <label className={styles.switch}>
                <input
                  type="checkbox"
                  checked={theme === 'dark'}
                  onChange={() => setTheme(theme === 'light' ? 'dark' : 'light')}
                />
                <span className={styles.slider}></span>
              </label>
            </div>
          </div>
        </section>

        {/* Security Section */}
        <section className={styles.settingsSection}>
          <h2>Security</h2>
          <div className={styles.securityActions}>
            <button className={styles.secondaryBtn} onClick={() => setShowPasswordChange(!showPasswordChange)}>
              {showPasswordChange ? 'Cancel' : 'Change Password'}
            </button>

            {showPasswordChange && (
              <div className={styles.formGroup} style={{ marginTop: '1rem' }}>
                <p className={styles.infoText}>
                  Password changes are currently handled by Firebase. You'll receive an email with a password reset link.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Action Buttons */}
        <div className={styles.actionButtons}>
          <button
            className={styles.primaryBtn}
            onClick={handleSaveSettings}
            disabled={isSaving}
          >
            {isSaving ? 'Saving...' : 'Save Changes'}
          </button>
          <button
            className={styles.dangerBtn}
            onClick={handleLogout}
          >
            Logout
          </button>
          <button
            className={styles.deleteBtn}
            onClick={() => setShowDeleteModal(true)}
          >
            Delete Account
          </button>
        </div>

        {/* Delete Account Modal */}
        {showDeleteModal && (
          <div className={styles.modalOverlay} onClick={() => !isDeleting && setShowDeleteModal(false)}>
            <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
              <h2>Delete Account</h2>
              <p className={styles.warningText}>
                ⚠️ This action cannot be undone. All your data will be permanently deleted.
              </p>
              <p>
                This includes:
                <ul>
                  <li>Your profile and personal information</li>
                  <li>All appointments and bookings</li>
                  <li>Chat messages and conversations</li>
                  <li>Journal entries</li>
                </ul>
              </p>

              <div className={styles.formGroup}>
                <label htmlFor="deletePassword">Enter your password to confirm:</label>
                <input
                  id="deletePassword"
                  type="password"
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  placeholder="Enter your password"
                  disabled={isDeleting}
                  onKeyPress={(e) => {
                    if (e.key === 'Enter' && !isDeleting) {
                      handleDeleteAccount();
                    }
                  }}
                />
              </div>

              <div className={styles.modalButtons}>
                <button
                  className={styles.secondaryBtn}
                  onClick={() => !isDeleting && setShowDeleteModal(false)}
                  disabled={isDeleting}
                >
                  Cancel
                </button>
                <button
                  className={styles.deleteConfirmBtn}
                  onClick={handleDeleteAccount}
                  disabled={isDeleting || !deletePassword}
                >
                  {isDeleting ? 'Deleting...' : 'Delete Account Permanently'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Settings;
