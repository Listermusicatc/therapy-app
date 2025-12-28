import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { doc, updateDoc, serverTimestamp, collection, query, where, getDocs } from 'firebase/firestore';
import { db, auth } from '../firebase';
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
  const roomToken = searchParams.get('room') || '';

  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [appointmentId, setAppointmentId] = useState<string | null>(null);
  const [sessionDuration, setSessionDuration] = useState(0);
  const [api, setApi] = useState<any>(null);
  const startTimeRef = useRef<Date | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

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
        script.onerror = () => reject(new Error('Failed to load Jitsi script'));
        document.body.appendChild(script);
      });
    };

    const verifyAndInit = async () => {
      if (!roomToken) {
        setAuthorized(false);
        setErrorMessage('Missing room token');
        return;
      }

      // Wait for authentication if user is not yet available
      let user = auth.currentUser;
      if (!user) {
        // Wait up to 5 seconds for authentication
        await new Promise<void>((resolve) => {
          const unsubscribe = auth.onAuthStateChanged((u) => {
            if (u) {
              user = u;
              unsubscribe();
              resolve();
            }
          });
          setTimeout(() => {
            unsubscribe();
            resolve();
          }, 5000);
        });
      }

      if (!user) {
        setAuthorized(false);
        setErrorMessage('You must be logged in to join this session');
        return;
      }

      try {
        console.log('VideoSession: Looking up appointment with roomToken:', roomToken);
        
        // Check if roomToken is a full room name (starts with 'therapy-') or just a token
        let queryRoomToken = roomToken;
        if (roomToken.startsWith('therapy-')) {
          // Extract the token part from the full room name
          const parts = roomToken.split('-');
          if (parts.length >= 3) {
            queryRoomToken = parts[parts.length - 1]; // Last part is the token
          }
        }
        
        console.log('VideoSession: Using query token:', queryRoomToken);
        const q = query(collection(db, 'appointments'), where('roomToken', '==', queryRoomToken));
        const snaps = await getDocs(q);
        console.log('VideoSession: Found appointments:', snaps.docs.length);
        
        if (snaps.empty) {
          setAuthorized(false);
          setErrorMessage('Session not found');
          return;
        }

        const apptSnap = snaps.docs[0];
        const appt = apptSnap.data() as any;
        console.log('VideoSession: Appointment data:', { userId: appt.userId, therapistId: appt.therapistId, status: appt.status });
        console.log('VideoSession: Current user:', user?.uid);
        
        const isParticipant = user && (user.uid === appt.userId || user.uid === appt.therapistId);
        console.log('VideoSession: Is participant:', isParticipant);
        
        if (!isParticipant) {
          setAuthorized(false);
          setErrorMessage('You are not authorized to join this session');
          return;
        }

        setAuthorized(true);
        setAppointmentId(apptSnap.id);

        await loadJitsiScript();

        if (!mounted) return;

        const domain = 'meet.jit.si';
        let realRoomName;
        if (roomToken.startsWith('therapy-')) {
          // Room parameter is already the full room name
          realRoomName = roomToken;
        } else {
          // Construct full room name from appointment data
          realRoomName = `therapy-${apptSnap.id}-${roomToken}`;
        }
        console.log('VideoSession: Joining room:', realRoomName);
        
        const options = {
          roomName: realRoomName,
          parentNode: jitsiContainerRef.current,
          width: '100%',
          height: 700,
          // Config improvements for better UX & connectivity
          configOverwrite: {
            // skip prejoin to reduce clicks (will auto-join if allowed)
            prejoinPageEnabled: false,
            // join muted by default to avoid sudden audio
            startWithAudioMuted: true,
            startWithVideoMuted: false,
            // reduce bandwidth usage for low-bandwidth users
            channelLastN: 3,
            startBitrate: 200,
            enableLayerSuspension: true,
            // disable unnecessary features that may impact performance
            openBridgeChannel: true,
          },
          interfaceConfigOverwrite: {
            SHOW_JITSI_WATERMARK: false,
            SHOW_PROMOTIONAL_CLOSE_PAGE: false,
            DEFAULT_BACKGROUND: '#f5f6f8',
            // simplify toolbar
            TOOLBAR_BUTTONS: [
              'microphone',
              'camera',
              'desktop',
              'hangup',
              'chat',
              'raisehand',
              'tileview'
            ],
            // avoid distracting notifications inside the Jitsi UI
            NOTIFICATION_TIMEOUT: 2000,
          },
          userInfo: {
            // show friendly name when available
            displayName: auth.currentUser?.displayName || auth.currentUser?.email || 'Guest'
          }
        };

        const jitsiApi = new window.JitsiMeetExternalAPI(domain, options);
        setApi(jitsiApi);

        jitsiApi.addEventListener('videoConferenceJoined', () => {
          startTimeRef.current = new Date();
        });

        jitsiApi.addEventListener('videoConferenceLeft', async () => {
          try {
            const appId = apptSnap.id;
            if (appId) {
              const apptRef = doc(db, 'appointments', appId);
              await updateDoc(apptRef, {
                status: 'completed',
                endedAt: serverTimestamp(),
              });
            }
          } catch (err) {
            console.error('Failed to mark appointment completed', err);
          }
        });
      } catch (err) {
        console.error('VideoSession error', err);
        setAuthorized(false);
        setErrorMessage('Failed to initialize session');
      }
    };

    verifyAndInit();

    return () => {
      mounted = false;
      try {
        if (api && typeof api.dispose === 'function') api.dispose();
      } catch (e) {
        // ignore
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomToken]);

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
    navigate('/dashboard');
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
        {authorized === false && (
          <div className={styles.errorBox}>
            <p>{errorMessage || 'Not authorized to join this session.'}</p>
          </div>
        )}
        <div ref={jitsiContainerRef} className={styles.jitsiContainer}></div>
      </div>
    </Layout>
  );
};

export default VideoSession;
