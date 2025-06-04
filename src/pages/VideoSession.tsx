import React, { useEffect, useRef, useState } from 'react';
import Layout from '../components/Layout';
import styles from '../styles/VideoSession.module.scss';

declare global {
  interface Window {
    JitsiMeetExternalAPI: any;
  }
}

const VideoSession = () => {
  const jitsiContainerRef = useRef<HTMLDivElement>(null);
  const [roomName, setRoomName] = useState('');
  const [api, setApi] = useState<any>(null);

  const loadJitsiScript = () => {
    return new Promise((resolve, reject) => {
      const existingScript = document.getElementById('jitsi-script');
      if (!existingScript) {
        const script = document.createElement('script');
        script.src = 'https://meet.jit.si/external_api.js';
        script.id = 'jitsi-script';
        script.async = true;
        script.onload = resolve;
        script.onerror = reject;
        document.body.appendChild(script);
      } else {
        resolve(true);
      }
    });
  };

  const generateRandomRoom = () => {
    const randomId = Math.random().toString(36).substring(2, 10);
    setRoomName(`therapy-room-${randomId}`);
  };

  const startSession = async () => {
    if (!roomName.trim()) {
      alert('Please enter a room name');
      return;
    }
    await loadJitsiScript();
    const domain = 'meet.jit.si';
    const options = {
      roomName,
      parentNode: jitsiContainerRef.current,
      width: '100%',
      height: 600,
      interfaceConfigOverwrite: {
        SHOW_JITSI_WATERMARK: false,
        DEFAULT_BACKGROUND: '#f5f6f8',
      },
    };
    const jitsiApi = new window.JitsiMeetExternalAPI(domain, options);
    setApi(jitsiApi);
    console.log('✅ Jitsi session started:', roomName);
  };

  const endSession = () => {
    if (api) {
      api.dispose();
      setApi(null);
      console.log('❌ Jitsi session ended.');
    }
  };

  return (
    <Layout>
      <div className={styles.videoSessionPage}>
        <h1>Test Video Session</h1>

        <div className={styles.controls}>
          <input
            type="text"
            placeholder="Enter Room Name"
            value={roomName}
            onChange={(e) => setRoomName(e.target.value)}
          />
          <button onClick={generateRandomRoom}>🎲 Random Room</button>
          <button onClick={startSession}>Start Session</button>
          {api && <button onClick={endSession}>End Session</button>}
        </div>

        <div ref={jitsiContainerRef} className={styles.jitsiContainer}></div>
      </div>
    </Layout>
  );
};

export default VideoSession;
