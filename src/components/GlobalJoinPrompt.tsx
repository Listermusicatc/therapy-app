import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import styles from '../styles/Dashboard.module.scss';

const GlobalJoinPrompt = () => {
  const [joinPrompt, setJoinPrompt] = useState<{ room: string; apptId: string } | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const checkPendingJoin = () => {
      const pendingJoin = sessionStorage.getItem('pendingJoin');
      if (pendingJoin) {
        try {
          const joinData = JSON.parse(pendingJoin);
          const timestamp = joinData.timestamp;
          const now = Date.now();
          // Only show if less than 5 minutes old
          if (now - timestamp < 5 * 60 * 1000) {
            setJoinPrompt({ room: joinData.room, apptId: joinData.apptId });
          } else {
            sessionStorage.removeItem('pendingJoin');
          }
        } catch (e) {
          sessionStorage.removeItem('pendingJoin');
        }
      } else {
        setJoinPrompt(null);
      }
    };

    // Check immediately
    checkPendingJoin();
    
    // Check every 2 seconds for more responsive updates
    const interval = setInterval(checkPendingJoin, 2000);

    return () => clearInterval(interval);
  }, []);

  const handleJoin = () => {
    if (!joinPrompt) return;
    try {
      sessionStorage.removeItem('pendingJoin');
      setJoinPrompt(null);
      navigate(`/video-session?room=${joinPrompt.room}`);
    } catch (error) {
      console.error('Failed to navigate to video session:', error);
      // Fallback: try again or show error
      alert('Failed to join session. Please try again.');
    }
  };

  const dismissPrompt = () => {
    sessionStorage.removeItem('pendingJoin');
    setJoinPrompt(null);
  };

  if (!joinPrompt) return null;

  return (
    <div className={styles.joinPromptOverlay}>
      <div className={styles.joinPrompt}>
        <p>Your therapist started a session.</p>
        <div className={styles.joinPromptButtons}>
          <button onClick={handleJoin}>Join Now</button>
          <button onClick={dismissPrompt}>Dismiss</button>
        </div>
      </div>
    </div>
  );
};

export default GlobalJoinPrompt;