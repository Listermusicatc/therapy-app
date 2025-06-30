import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Layout from '../components/Layout';
import styles from '../styles/VideoSession.module.scss';

const PreJoinScreen = () => {
  const navigate = useNavigate();
  const { roomId } = useParams();
  const [displayName, setDisplayName] = useState('');
  const [micOn, setMicOn] = useState(true);
  const [cameraOn, setCameraOn] = useState(true);

  const handleJoin = () => {
    navigate(`/videoSession/${roomId}`, {
      state: {
        displayName: displayName || 'Therapy User',
        micOn,
        cameraOn,
        appointmentInfo: {
          clientName: 'John Doe', // 💡 Replace dynamically later
          date: '2025-07-01',
          time: '14:00'
        }
      }
    });
  };

  return (
    <Layout>
      <div className={styles.preJoin}>
        <h2>Get Ready to Join</h2>
        <input
          type="text"
          placeholder="Your Name (optional)"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
        />

        <div className={styles.toggles}>
          <label>
            <input
              type="checkbox"
              checked={micOn}
              onChange={() => setMicOn(!micOn)}
            />
            Microphone On
          </label>
          <label>
            <input
              type="checkbox"
              checked={cameraOn}
              onChange={() => setCameraOn(!cameraOn)}
            />
            Camera On
          </label>
        </div>

        <button onClick={handleJoin}>Join Session</button>
      </div>
    </Layout>
  );
};

export default PreJoinScreen;
