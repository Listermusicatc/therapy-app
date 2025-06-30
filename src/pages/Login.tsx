import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
} from 'firebase/auth';
import { auth, db } from '../firebase';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import { createUserMetadata } from '../utils/createUserMetadata';
import styles from '../styles/Login.module.scss';

const Login = () => {
  const [isSignUp, setIsSignUp] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState('user');
  const [anonymous, setAnonymous] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);

    try {
      if (isSignUp) {
        if (password !== confirmPassword) {
          setErrorMsg("Passwords don't match.");
          setLoading(false);
          return;
        }

        const userCred = await createUserWithEmailAndPassword(auth, email, password);
        const uid = userCred.user.uid;

        await setDoc(doc(db, 'users', uid), {
          email,
          role,
          anonymous,
        });

        // 💥 Create metadata doc for notifications
        await createUserMetadata(uid);

        if (role === 'therapist') {
          navigate('/therapist/profile-setup');
        } else {
          navigate('/dashboard');
        }
      } else {
        const userCred = await signInWithEmailAndPassword(auth, email, password);
        const uid = userCred.user.uid;

        const userDoc = await getDoc(doc(db, 'users', uid));
        const userData = userDoc.exists() ? userDoc.data() : { role: 'user' };

        if (userData.role === 'therapist') {
          const profileDoc = await getDoc(doc(db, 'therapists', uid));
          if (profileDoc.exists()) {
            navigate('/therapist/dashboard');
          } else {
            navigate('/therapist/profile-setup');
          }
        } else {
          navigate('/dashboard');
        }
      }
    } catch (error: any) {
      setErrorMsg(error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.authContainer}>
      <h2>{isSignUp ? 'Sign Up' : 'Log In'}</h2>
      <form onSubmit={handleSubmit}>
        <input
          type="email"
          placeholder="Email"
          required
          value={email}
          onChange={e => setEmail(e.target.value)}
        />

        <input
          type="password"
          placeholder="Password"
          required
          value={password}
          onChange={e => setPassword(e.target.value)}
        />

        {isSignUp && (
          <>
            <input
              type="password"
              placeholder="Confirm Password"
              required
              value={confirmPassword}
              onChange={e => setConfirmPassword(e.target.value)}
            />

            <select value={role} onChange={e => setRole(e.target.value)}>
              <option value="user">Client</option>
              <option value="therapist">Therapist</option>
            </select>

            <label className={styles.checkbox}>
              <input
                type="checkbox"
                checked={anonymous}
                onChange={e => setAnonymous(e.target.checked)}
              />
              Join Anonymously?
            </label>
          </>
        )}

        <button type="submit" disabled={loading}>
          {loading ? 'Please wait...' : isSignUp ? 'Sign Up' : 'Log In'}
        </button>

        {errorMsg && <p className={styles.error}>{errorMsg}</p>}
      </form>

      <p className={styles.toggleText}>
        {isSignUp ? 'Already have an account?' : "Don't have an account?"}{' '}
        <button type="button" onClick={() => setIsSignUp(!isSignUp)}>
          {isSignUp ? 'Log In' : 'Sign Up'}
        </button>
      </p>
    </div>
  );
};

export default Login;
