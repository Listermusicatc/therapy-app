import React, { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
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
  const roomName = searchParams.get('room') || 'therapy-default-room';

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

      new window.JitsiMeetExternalAPI(domain, options);
    });
  }, [roomName]);

  return (
    <Layout>
      <div className={styles.videoSessionPage}>
        <h2>Video Therapy Session</h2>
        <p className={styles.roomInfo}>Room: <strong>{roomName}</strong></p>
        <div ref={jitsiContainerRef} className={styles.jitsiContainer}></div>
      </div>
    </Layout>
  );
};

export default VideoSession;
