import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';
import styles from '../styles/VideoSession.module.scss';

declare global {
  interface Window {
    JitsiMeetExternalAPI: any;
  }
}

const VideoSession = () => {
  const jitsiContainerRef = useRef<HTMLDivElement>(null);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const roomName = searchParams.get('room') || 'therapy-default-room';
  const [sessionDuration, setSessionDuration] = useState(0);
  const [api, setApi] = useState<any>(null);
  const startTimeRef = useRef<Date | null>(null);

  useEffect(() => {
    const loadJitsiScript = () => {
      return new Promise<void>((resolve, reject) => {
        if (document.getElementById('jitsi-script')) {
          resolve();
          return;
        }
        const script = document.createElement('script');
        script.src = 'https://meet.jit.si/external_api.js';
        script.id = 'jitsi-script';
        script.async = true;
        script.onload = () => resolve();
        script.onerror = () => reject();
        document.body.appendChild(script);
      });
    };

    loadJitsiScript().then(() => {
      const domain = 'meet.jit.si';
      const options = {
        roomName,
        parentNode: jitsiContainerRef.current,
        width: '100%',
        height: 700,
        configOverwrite: {
          prejoinPageEnabled: true,
        },
        interfaceConfigOverwrite: {
          SHOW_JITSI_WATERMARK: false,
          SHOW_PROMOTIONAL_CLOSE_PAGE: false,
          DEFAULT_BACKGROUND: '#f5f6f8',
        },
      };

      const jitsiApi = new window.JitsiMeetExternalAPI(domain, options);
      setApi(jitsiApi);

      jitsiApi.addEventListener('videoConferenceJoined', () => {
        startTimeRef.current = new Date();
      });

      jitsiApi.addEventListener('videoConferenceLeft', () => {
        // Handle end of call
      });
    });
  }, [roomName]);

  useEffect(() => {
    if (!startTimeRef.current) return;
    const interval = setInterval(() => {
      setSessionDuration(Math.floor((new Date().getTime() - startTimeRef.current!.getTime()) / 1000));
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleEndCall = () => {
    if (api) {
      api.dispose();
    }
    navigate('/dashboard'); // Or /therapist for therapist
  };

  return (
    <Layout>
      <div className={styles.videoSessionPage}>
        <div className={styles.header}>
          <h2>Video Therapy Session</h2>
          <div className={styles.controls}>
            <span className={styles.timer}>Duration: {formatDuration(sessionDuration)}</span>
            <button className={styles.endCallBtn} onClick={handleEndCall}>End Call</button>
          </div>
        </div>
        <p className={styles.roomInfo}>Room: <strong>{roomName}</strong></p>
        <div ref={jitsiContainerRef} className={styles.jitsiContainer}></div>
      </div>
    </Layout>
  );
};

export default VideoSession;
