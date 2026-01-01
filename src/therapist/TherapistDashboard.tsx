import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDocs,
  query,
  updateDoc,
  where,
  getDoc,
  serverTimestamp,
  onSnapshot,
} from 'firebase/firestore';
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { useNavigate } from 'react-router-dom';
import { auth, db, storage } from '../firebase';
import { useToast } from '../context/ToastContext';
import { Calendar, dateFnsLocalizer } from 'react-big-calendar';
import { format, parse, startOfWeek, getDay } from 'date-fns';
import { enUS } from 'date-fns/locale';
import 'react-big-calendar/lib/css/react-big-calendar.css';
import styles from '../styles/TherapistDashboard.module.scss';

const localizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek,
  getDay,
  locales: {
    'en-US': enUS,
  },
});

const TherapistDashboard = () => {
  const [appointments, setAppointments] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [selectedClient, setSelectedClient] = useState<any>(null);
  const [clientModalOpen, setClientModalOpen] = useState(false);
  const [clientAppointments, setClientAppointments] = useState<any[]>([]);
  const [editingApptId, setEditingApptId] = useState<string | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editStatus, setEditStatus] = useState('');
  const [apptSaving, setApptSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showSettings, setShowSettings] = useState(false);

  // Profile fields
  const [avatar, setAvatar] = useState('');
  const [bio, setBio] = useState('');
  const [name, setName] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [experience, setExperience] = useState('');
  const [certifications, setCertifications] = useState('');
  const [languages, setLanguages] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [saving, setSaving] = useState(false);

  // Calendar events
  const [calendarEvents, setCalendarEvents] = useState<any[]>([]);
  const [availabilityEvents, setAvailabilityEvents] = useState<any[]>([]);
  const [availability, setAvailability] = useState<any>({});
  const [calendarConnected, setCalendarConnected] = useState(false);
  const [calendarType, setCalendarType] = useState<'google' | 'outlook' | null>(null);
  const [syncing, setSyncing] = useState(false);

  const navigate = useNavigate();
  const user = auth.currentUser;
  const toast = useToast();
  const defaultAvatar = "https://cdn.pixabay.com/photo/2016/08/08/09/17/avatar-1577909_1280.png";
  const today = new Date().toLocaleDateString(undefined, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const handleStartVideo = async (appId: string) => {
    // generate an unguessable token for this session
    const generateToken = () => {
      try {
        const arr = new Uint8Array(16);
        window.crypto.getRandomValues(arr);
        return Array.from(arr).map((b) => ('0' + b.toString(16)).slice(-2)).join('');
      } catch (e) {
        return Math.random().toString(36).slice(2) + Date.now().toString(36);
      }
    };
    const token = generateToken();
    const roomName = `therapy-${appId}-${token}`;
    try {
      // optimistic UI
      setAppointments((prev) => prev.map((p) => (p.id === appId ? { ...p, status: 'started', roomToken: token, roomName } : p)));
      const apptRef = doc(db, 'appointments', appId);
      await retryWithBackoff(() => updateDoc(apptRef, {
        status: 'started',
        roomToken: token,
        roomName,
        startedAt: serverTimestamp(),
      }));
      toast.push({ message: 'Session started', type: 'success' });
    } catch (err) {
      console.error('Failed to mark appointment started', err);
      toast.push({ message: 'Failed to start session', type: 'error' });
    }
    // navigate using the full room name for consistency
    navigate(`/video-session?room=${roomName}`);
  };

  // retry helper
  const retryWithBackoff = async <T,>(fn: () => Promise<T>, retries = 2, delay = 500): Promise<T> => {
    try {
      return await fn();
    } catch (err) {
      if (retries <= 0) throw err;
      await new Promise((res) => setTimeout(res, delay));
      return retryWithBackoff(fn, retries - 1, delay * 2);
    }
  };

  useEffect(() => {
    if (!user) return;

    // Listen for calendar authorization messages from callback window
    const handleCalendarMessage = async (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;

      if (event.data.type === 'GOOGLE_CALENDAR_AUTH_CODE' || event.data.type === 'OUTLOOK_CALENDAR_AUTH_CODE') {
        const { code, state } = event.data;
        const calendarType = state === 'google_calendar' ? 'google' : 'outlook';
        
        try {
          const codeVerifier = sessionStorage.getItem('google_code_verifier') || undefined;
          const response = await fetch(
            'https://us-central1-therapy-app-12920.cloudfunctions.net/exchangeCalendarToken/exchange',
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                code,
                calendarType,
                redirectUri: `${window.location.origin}/calendar-callback`,
                uid: user?.uid,
                codeVerifier,
              }),
            }
          );

          const result = await response.json();
          if (!response.ok) {
            const details = (result && (result.details || result.error)) || `HTTP ${response.status}`;
            throw new Error(typeof details === 'string' ? details : JSON.stringify(details));
          }

          // clear verifier after successful exchange
          if (calendarType === 'google') {
            sessionStorage.removeItem('google_code_verifier');
          }
          setCalendarConnected(true);
          setCalendarType(calendarType);
          toast.push({ message: `${calendarType === 'google' ? 'Google' : 'Outlook'} Calendar connected successfully!`, type: 'success' });
        } catch (error) {
          console.error('Token exchange error:', error);
          toast.push({ message: `Failed to connect calendar: ${error instanceof Error ? error.message : 'Unknown error'}`, type: 'error' });
        }
      } else if (event.data.type === 'CALENDAR_ERROR') {
        toast.push({ message: `Calendar connection failed: ${event.data.error}`, type: 'error' });
      }
    };

    window.addEventListener('message', handleCalendarMessage);
    return () => window.removeEventListener('message', handleCalendarMessage);
  }, [user, toast]);

  useEffect(() => {
    if (!user) return;

    // Real-time listener for therapist appointments
    const q = query(collection(db, 'appointments'), where('therapistId', '==', user.uid));
    const unsub = onSnapshot(q, async (snapshot: any) => {
      const data = snapshot.docs.map((d: any) => ({ id: d.id, ...(d.data() as any) }));

      // Check for past appointments and mark as cancelled
      const now = new Date();
      for (const appt of data) {
        try {
          if ((appt.status === 'pending' || appt.status === 'confirmed') && appt.date && appt.time) {
            // Parse as ISO: 'YYYY-MM-DD' + 'T' + 'HH:MM'
            const iso = `${appt.date}T${appt.time}`;
            const apptDateTime = new Date(iso);
            if (!isNaN(apptDateTime.getTime()) && apptDateTime < now) {
              const apptRef = doc(db, 'appointments', appt.id);
              await updateDoc(apptRef, { status: 'cancelled' });
            }
          }
        } catch (err) {
          console.error('Failed to cancel past appointment', err);
        }
      }

      setAppointments(data);

      // Convert appointments to calendar events
      const events = data.map((appt: any) => {
        const start = new Date(`${appt.date}T${appt.time}`);
        const end = new Date(start.getTime() + 60 * 60 * 1000); // Assume 1 hour
        const client = clients.find((c) => c.id === appt.userId);
        const clientName = client?.name || client?.email || appt.userId;
        
        // Color coding based on status
        let color = '#3174ad'; // default blue
        switch (appt.status) {
          case 'pending': color = '#ffa500'; break; // orange
          case 'confirmed': color = '#32cd32'; break; // green
          case 'started': color = '#1e90ff'; break; // dodger blue
          case 'completed': color = '#228b22'; break; // forest green
          case 'cancelled': color = '#dc143c'; break; // crimson
        }
        
        return {
          id: appt.id,
          title: `Appointment with ${clientName}`,
          start,
          end,
          resource: appt,
          color,
        };
      });
      setCalendarEvents(events);

      // Check for upcoming appointments and show notifications
      const currentTime = new Date();
      const upcomingSoon = data.filter((appt: any) => {
        if (appt.status !== 'confirmed') return false;
        const apptDateTime = new Date(`${appt.date}T${appt.time}`);
        const timeDiff = apptDateTime.getTime() - currentTime.getTime();
        const hoursDiff = timeDiff / (1000 * 60 * 60);
        return hoursDiff > 0 && hoursDiff <= 24; // Within next 24 hours
      });

      if (upcomingSoon.length > 0) {
        upcomingSoon.forEach((appt: any) => {
          const client = clients.find(c => c.id === appt.userId);
          const clientName = client?.name || client?.email || appt.userId;
          const apptDateTime = new Date(`${appt.date}T${appt.time}`);
          const timeUntil = Math.round((apptDateTime.getTime() - currentTime.getTime()) / (1000 * 60 * 60) * 10) / 10;
          
          toast.push({
            message: `Upcoming appointment with ${clientName} in ${timeUntil} hours (${appt.date} ${appt.time})`,
            type: 'info'
          });
        });
      }

      setLoading(false);
    });

    // fetch profile once
    const fetchProfile = async () => {
      if (!user) return;
      const profileRef = doc(db, 'therapists', user.uid);
      const snap = await getDoc(profileRef);
      if (snap.exists()) {
        const data = snap.data();
        setAvatar(data?.avatar || '');
        setBio(data?.bio || '');
        setName(data?.name || '');
        setSpecialization(data?.specialization || '');
        setExperience(data?.experience || '');
        setCertifications((data?.certifications || []).join(', '));
        setLanguages((data?.languages || []).join(', '));
        setAvailability(data?.availability || {});
        setCalendarConnected(data?.calendarConnected || false);
        setCalendarType(data?.calendarType || null);
        
        // Create availability events
        const availability = data?.availability || {};
        const availEvents: any[] = [];
        
        Object.entries(availability).forEach(([day, slots]: [string, any]) => {
          if (Array.isArray(slots)) {
            slots.forEach((slot: any, index: number) => {
              if (slot.start && slot.end) {
                // Create events for the next 4 weeks
                for (let week = 0; week < 4; week++) {
                  const dayIndex = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].indexOf(day);
                  const today = new Date();
                  const daysUntilNext = (dayIndex - today.getDay() + 7) % 7 + (week * 7);
                  const eventDate = new Date(today);
                  eventDate.setDate(today.getDate() + daysUntilNext);
                  
                  const startDateTime = new Date(eventDate);
                  const [startHour, startMin] = slot.start.split(':');
                  startDateTime.setHours(parseInt(startHour), parseInt(startMin), 0, 0);
                  
                  const endDateTime = new Date(eventDate);
                  const [endHour, endMin] = slot.end.split(':');
                  endDateTime.setHours(parseInt(endHour), parseInt(endMin), 0, 0);
                  
                  availEvents.push({
                    id: `avail-${day}-${week}-${index}`,
                    title: '✓ Available',
                    start: startDateTime,
                    end: endDateTime,
                    resource: { type: 'availability' },
                    color: '#e8f5e8', // light green
                    style: { border: '1px dashed #90ee90' }
                  });
                }
              }
            });
          }
        });
        
        setAvailabilityEvents(availEvents);
      }
    };

    fetchProfile();

    return () => unsub();
  }, [user]);

  // derive clients from appointments
  useEffect(() => {
    const userIds = Array.from(new Set(appointments.map((a) => a.userId).filter(Boolean)));
    if (userIds.length === 0) {
      setClients([]);
      return;
    }

    (async () => {
      try {
        const clientDocs = await Promise.all(
          userIds.map((id) => getDoc(doc(db, 'users', id)))
        );
        const list = clientDocs.map((snap, i) => ({
          id: userIds[i],
          ...(snap.exists() ? snap.data() : { email: '', name: '' }),
        }));
        setClients(list);
      } catch (err) {
        console.error('Failed to load clients', err);
      }
    })();
  }, [appointments]);

  // Update calendar events when clients change
  useEffect(() => {
    const events = appointments.map((appt: any) => {
      const start = new Date(`${appt.date}T${appt.time}`);
      const end = new Date(start.getTime() + 60 * 60 * 1000); // Assume 1 hour
      const client = clients.find((c) => c.id === appt.userId);
      const clientName = client?.name || client?.email || appt.userId;
      
      // Color coding based on status
      let color = '#3174ad'; // default blue
      switch (appt.status) {
        case 'pending': color = '#ffa500'; break; // orange
        case 'confirmed': color = '#32cd32'; break; // green
        case 'started': color = '#1e90ff'; break; // dodger blue
        case 'completed': color = '#228b22'; break; // forest green
        case 'cancelled': color = '#dc143c'; break; // crimson
      }
      
      return {
        id: appt.id,
        title: `Appointment with ${clientName}`,
        start,
        end,
        resource: appt,
        color,
      };
    });
    setCalendarEvents(events);
  }, [appointments, clients]);

  const openClientModal = (client: any) => {
    setSelectedClient(client);
    const appts = appointments.filter((a) => a.userId === client.id);
    setClientAppointments(appts);
    setClientModalOpen(true);
  };

  const closeClientModal = () => {
    setSelectedClient(null);
    setClientAppointments([]);
    setEditingApptId(null);
    setClientModalOpen(false);
  };

  const beginEditAppt = (appt: any) => {
    setEditingApptId(appt.id);
    setEditDate(appt.date || '');
    setEditTime(appt.time || '');
    setEditStatus(appt.status || 'pending');
  };

  const cancelAppointment = async (id: string) => {
    // optimistic update
    const prev = appointments;
    setAppointments((s) => s.map((a) => (a.id === id ? { ...a, status: 'cancelled' } : a)));
    try {
      await retryWithBackoff(() => updateDoc(doc(db, 'appointments', id), { status: 'cancelled' }));
      toast.push({ message: 'Appointment cancelled', type: 'success' });
    } catch (err) {
      console.error('Failed to cancel appointment', err);
      setAppointments(prev);
      toast.push({ message: 'Failed to cancel appointment', type: 'error' });
    }
  };

  const completeAppointment = async (id: string) => {
    const prev = appointments;
    setAppointments((s) => s.map((a) => (a.id === id ? { ...a, status: 'completed' } : a)));
    try {
      await retryWithBackoff(() => updateDoc(doc(db, 'appointments', id), { status: 'completed', endedAt: serverTimestamp() }));
      toast.push({ message: 'Appointment marked completed', type: 'success' });
    } catch (err) {
      console.error('Failed to complete appointment', err);
      setAppointments(prev);
      toast.push({ message: 'Failed to mark completed', type: 'error' });
    }
  };

  const connectGoogleCalendar = async () => {
    // Generate PKCE challenge
    const generateCodeChallenge = async (codeVerifier: string) => {
      const encoder = new TextEncoder();
      const data = encoder.encode(codeVerifier);
      const hash = await crypto.subtle.digest('SHA-256', data);
      return btoa(String.fromCharCode(...Array.from(new Uint8Array(hash))))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=/g, '');
    };

    const generateCodeVerifier = () => {
      const array = new Uint8Array(32);
      crypto.getRandomValues(array);
      return btoa(String.fromCharCode(...Array.from(array)))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=/g, '');
    };

    try {
      const clientId = process.env.REACT_APP_GOOGLE_CLIENT_ID;
      if (!clientId) {
        toast.push({ message: 'Google Calendar not configured. Please check environment variables.', type: 'error' });
        return;
      }

      const redirectUri = `${window.location.origin}/calendar-callback`;
      const codeVerifier = generateCodeVerifier();
      const codeChallenge = await generateCodeChallenge(codeVerifier);
      
      // Store verifier in session storage for exchange later
      sessionStorage.setItem('google_code_verifier', codeVerifier);
      
      const scopes = [
        'https://www.googleapis.com/auth/calendar.events',
        'https://www.googleapis.com/auth/calendar'
      ];
      
      const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      authUrl.searchParams.append('client_id', clientId);
      authUrl.searchParams.append('redirect_uri', redirectUri);
      authUrl.searchParams.append('response_type', 'code');
      authUrl.searchParams.append('scope', scopes.join(' '));
      authUrl.searchParams.append('access_type', 'offline');
      authUrl.searchParams.append('prompt', 'consent');
      authUrl.searchParams.append('code_challenge', codeChallenge);
      authUrl.searchParams.append('code_challenge_method', 'S256');
      authUrl.searchParams.append('state', 'google_calendar');
      
      window.open(authUrl.toString(), 'Google Calendar Authorization', 'width=600,height=600');
    } catch (error) {
      console.error('Google Calendar connection error:', error);
      toast.push({ message: 'Failed to initiate Google Calendar connection', type: 'error' });
    }
  };

  const connectOutlookCalendar = async () => {
    try {
      const clientId = process.env.REACT_APP_OUTLOOK_CLIENT_ID;
      if (!clientId) {
        toast.push({ message: 'Outlook Calendar not configured. Please check environment variables.', type: 'error' });
        return;
      }

      const redirectUri = `${window.location.origin}/calendar-callback`;
      const scopes = [
        'Calendars.ReadWrite',
        'offline_access'
      ];
      
      const authUrl = new URL('https://login.microsoftonline.com/common/oauth2/v2.0/authorize');
      authUrl.searchParams.append('client_id', clientId);
      authUrl.searchParams.append('response_type', 'code');
      authUrl.searchParams.append('redirect_uri', redirectUri);
      authUrl.searchParams.append('scope', scopes.join(' '));
      authUrl.searchParams.append('response_mode', 'query');
      authUrl.searchParams.append('state', 'outlook_calendar');
      
      window.open(authUrl.toString(), 'Outlook Calendar Authorization', 'width=600,height=600');
    } catch (error) {
      console.error('Outlook Calendar connection error:', error);
      toast.push({ message: 'Failed to initiate Outlook Calendar connection', type: 'error' });
    }
  };

  const disconnectCalendar = async () => {
    if (!user) return;
    await updateDoc(doc(db, 'therapists', user.uid), {
      googleCalendarToken: null,
      outlookCalendarToken: null,
      calendarConnected: false,
      calendarType: null
    });
    setCalendarConnected(false);
    setCalendarType(null);
    toast.push({ message: 'Calendar disconnected', type: 'success' });
  };

  const syncToCalendar = async () => {
    if (!calendarConnected || !user) {
      toast.push({ message: 'Please connect a calendar first', type: 'error' });
      return;
    }

    setSyncing(true);
    const upcomingAppts = appointments.filter(a => 
      (a.status === 'confirmed' || a.status === 'pending') &&
      new Date(`${a.date}T${a.time}`) > new Date()
    );

    try {
      // Get the calendar token
      const profileRef = doc(db, 'therapists', user.uid);
      const snap = await getDoc(profileRef);
      const token = snap.data()?.[calendarType === 'google' ? 'googleCalendarToken' : 'outlookCalendarToken'];

      if (!token) {
        toast.push({ message: 'Calendar token expired. Please reconnect.', type: 'error' });
        setSyncing(false);
        return;
      }

      let syncedCount = 0;
      for (const appt of upcomingAppts) {
        const client = clients.find(c => c.id === appt.userId);
        const clientName = client?.name || client?.email || 'Client';
        const startDateTime = new Date(`${appt.date}T${appt.time}`);
        const endDateTime = new Date(startDateTime.getTime() + 60 * 60 * 1000);

        if (calendarType === 'google') {
          // Google Calendar API
          const event = {
            summary: `Therapy Session with ${clientName}`,
            description: `Status: ${appt.status}`,
            start: { dateTime: startDateTime.toISOString() },
            end: { dateTime: endDateTime.toISOString() },
          };

          await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(event),
          });
        } else if (calendarType === 'outlook') {
          // Microsoft Graph API
          const event = {
            subject: `Therapy Session with ${clientName}`,
            body: { contentType: 'Text', content: `Status: ${appt.status}` },
            start: { dateTime: startDateTime.toISOString(), timeZone: 'UTC' },
            end: { dateTime: endDateTime.toISOString(), timeZone: 'UTC' },
          };

          await fetch('https://graph.microsoft.com/v1.0/me/events', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(event),
          });
        }
        syncedCount++;
      }

      toast.push({ message: `${syncedCount} appointments synced to ${calendarType === 'google' ? 'Google' : 'Outlook'} Calendar`, type: 'success' });
    } catch (error) {
      console.error('Calendar sync error:', error);
      toast.push({ message: 'Failed to sync to calendar. Token may be expired.', type: 'error' });
    }
    setSyncing(false);
  };

  const exportToICal = () => {
    const upcomingAppts = appointments.filter(a => 
      a.status === 'confirmed' || a.status === 'pending'
    );
    
    if (upcomingAppts.length === 0) {
      toast.push({ message: 'No upcoming appointments to export', type: 'info' });
      return;
    }

    let icalContent = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//TherapyApp//Calendar Export//EN
`;

    upcomingAppts.forEach(appt => {
      const client = clients.find(c => c.id === appt.userId);
      const clientName = client?.name || client?.email || appt.userId;
      const startDateTime = new Date(`${appt.date}T${appt.time}`);
      const endDateTime = new Date(startDateTime.getTime() + 60 * 60 * 1000); // 1 hour
      
      const formatDateTime = (date: Date) => {
        return date.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
      };

      icalContent += `BEGIN:VEVENT
UID:${appt.id}@therapyapp
DTSTART:${formatDateTime(startDateTime)}
DTEND:${formatDateTime(endDateTime)}
SUMMARY:Therapy Session with ${clientName}
DESCRIPTION:Therapy appointment - Status: ${appt.status}
LOCATION:Video Call
END:VEVENT
`;
    });

    icalContent += 'END:VCALENDAR';

    const blob = new Blob([icalContent], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'therapy-appointments.ics';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    
    toast.push({ message: 'Calendar exported successfully', type: 'success' });
  };

  const saveAppointmentEdits = async (id: string) => {
    if (!id) return;
    setApptSaving(true);
    const prev = appointments;
    setAppointments((s) => s.map((a) => (a.id === id ? { ...a, date: editDate, time: editTime, status: editStatus } : a)));
    try {
      const apptRef = doc(db, 'appointments', id);
      await retryWithBackoff(() => updateDoc(apptRef, {
        date: editDate,
        time: editTime,
        status: editStatus,
      }));
      setEditingApptId(null);
      toast.push({ message: 'Appointment updated', type: 'success' });
    } catch (err) {
      console.error('Failed to save appointment edits', err);
      setAppointments(prev);
      toast.push({ message: 'Failed to update appointment', type: 'error' });
    }
    setApptSaving(false);
  };

  const handleSaveProfile = async () => {
    if (!user) return;
    setSaving(true);
    const profileRef = doc(db, 'therapists', user.uid);
    await updateDoc(profileRef, {
      avatar,
      bio,
      name,
      specialization,
      experience,
      certifications: certifications.split(',').map(c => c.trim()),
      languages: languages.split(',').map(l => l.trim()),
    });
    setSaving(false);
    setShowSettings(false);
  };

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    const storageRef = ref(storage, `avatars/${user.uid}`);
    const uploadTask = uploadBytesResumable(storageRef, file);

    uploadTask.on(
      'state_changed',
      (snapshot) => {
        const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
        setUploadProgress(progress);
      },
      (error) => {
        console.error(error);
      },
      async () => {
        const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
        setAvatar(downloadURL);
      }
    );
    };
  const pending = appointments.filter((a) => a.status === 'pending');
  const completed = appointments.filter((a) => a.status === 'completed');
  const cancelled = appointments.filter((a) => a.status === 'cancelled');
  const now = new Date();
  const upcoming = appointments
    .filter((a) => {
      if (a.status !== 'pending' && a.status !== 'confirmed') return false;
      const apptDateTime = new Date(`${a.date} ${a.time}`);
      return apptDateTime > now;
    })
    .slice(0, 5);

  return (
    <div className={styles.dashboardContainer}>
        <header className={styles.header}>
          <div>
            <h1>Therapist Dashboard</h1>
            <p>Welcome back, {name || 'Therapist'}</p>
          </div>
          <div className={styles.profileArea}>
            <img
              src={avatar || defaultAvatar}
              alt="avatar"
              className={styles.avatar}
              onClick={() => setShowSettings(true)}
            />
            <span className={styles.date}>{today}</span>
          </div>
        </header>

        <div className={styles.overviewCards}>
          <div className={styles.card}><h3>Total Appointments</h3><p>{appointments.length}</p></div>
          <div className={styles.card}><h3>Pending</h3><p>{pending.length}</p></div>
          <div className={styles.card}><h3>Completed</h3><p>{completed.length}</p></div>
          <div className={styles.card}><h3>Cancelled</h3><p>{cancelled.length}</p></div>
          <div className={styles.card}>
            <h3>Availability</h3>
            <p>{Object.keys(availability).length} days set</p>
            <small style={{fontSize: '0.8rem', color: '#666'}}>
              {Object.keys(availability).length === 0 ? 'No availability' : 
               Object.keys(availability).join(', ').substring(0, 30) + '...'}
            </small>
          </div>
        </div>

        <div className={styles.mainContent}>
          <div className={styles.contentWrapper}>
            <div className={styles.calendarSection}>
          <div className={styles.calendarHeader}>
            <h2>Appointment Calendar</h2>
            <div className={styles.calendarActions}>
              {!calendarConnected ? (
                <>
                  <button 
                    className={styles.connectBtn}
                    onClick={connectGoogleCalendar}
                  >
                    🔗 Connect Google Calendar
                  </button>
                  <button 
                    className={styles.connectBtn}
                    onClick={connectOutlookCalendar}
                  >
                    🔗 Connect Outlook Calendar
                  </button>
                </>
              ) : (
                <>
                  <span className={styles.connectedBadge}>
                    ✓ {calendarType === 'google' ? 'Google' : 'Outlook'} Connected
                  </span>
                  <button 
                    className={styles.syncBtn}
                    onClick={syncToCalendar}
                    disabled={syncing}
                  >
                    {syncing ? '🔄 Syncing...' : '🔄 Sync to Calendar'}
                  </button>
                  <button 
                    className={styles.disconnectBtn}
                    onClick={disconnectCalendar}
                  >
                    ✕ Disconnect
                  </button>
                </>
              )}
              <button 
                className={styles.exportBtn}
                onClick={exportToICal}
              >
                📅 Export .ics
              </button>
            </div>
          </div>
          <div className={styles.calendarLegend}>
            <span className={styles.legendItem}>
              <span className={styles.legendColor} style={{backgroundColor: '#e8f5e8'}}></span> Available
            </span>
            <span className={styles.legendItem}>
              <span className={styles.legendColor} style={{backgroundColor: '#ffa500'}}></span> Pending
            </span>
            <span className={styles.legendItem}>
              <span className={styles.legendColor} style={{backgroundColor: '#32cd32'}}></span> Confirmed
            </span>
            <span className={styles.legendItem}>
              <span className={styles.legendColor} style={{backgroundColor: '#1e90ff'}}></span> Started
            </span>
            <span className={styles.legendItem}>
              <span className={styles.legendColor} style={{backgroundColor: '#228b22'}}></span> Completed
            </span>
            <span className={styles.legendItem}>
              <span className={styles.legendColor} style={{backgroundColor: '#dc143c'}}></span> Cancelled
            </span>
          </div>
          <Calendar
            localizer={localizer}
            events={[...calendarEvents, ...availabilityEvents]}
            startAccessor="start"
            endAccessor="end"
            style={{ height: 500 }}
            selectable={true}
            onSelectEvent={(event) => {
              console.log('Event selected:', event);
              // Only handle appointment events, not availability
              if (event.resource?.type !== 'availability') {
                const appt = event.resource;
                const client = clients.find((c) => c.id === appt.userId);
                setSelectedClient(client);
                const appts = appointments.filter((a) => a.id === appt.id);
                setClientAppointments(appts);
                setClientModalOpen(true);
              }
            }}
            onSelectSlot={(slotInfo) => {
              console.log('Slot selected:', slotInfo);
              // Create new appointment
              const startDate = slotInfo.start;
              const now = new Date();
              now.setHours(0, 0, 0, 0); // Reset time to start of day for comparison
              
              if (startDate < now) {
                console.log('Past date detected');
                toast.push({ 
                  message: 'Cannot create appointments on past dates', 
                  type: 'error' 
                });
                return;
              }

              // Check if the selected time is within availability
              const dayName = startDate.toLocaleDateString('en-US', { weekday: 'long' });
              const timeStr = startDate.toTimeString().slice(0, 5);
              const daySlots = availability[dayName] || [];
              
              const isAvailable = daySlots.some((slot: any) => {
                if (!slot.start || !slot.end) return false;
                const [startHour, startMin] = slot.start.split(':').map(Number);
                const [endHour, endMin] = slot.end.split(':').map(Number);
                const [slotHour, slotMin] = timeStr.split(':').map(Number);
                
                const slotTime = slotHour * 60 + slotMin;
                const startTime = startHour * 60 + startMin;
                const endTime = endHour * 60 + endMin;
                
                return slotTime >= startTime && slotTime < endTime;
              });
              
              if (!isAvailable) {
                toast.push({ 
                  message: 'Selected time is not within your availability. Please check your availability settings.', 
                  type: 'error' 
                });
                return;
              }
              
              const dateStr = startDate.toISOString().split('T')[0];
              
              console.log('Available slot selected:', dateStr, timeStr);
              // Open a simple modal to create appointment
              const confirmCreate = window.confirm(`Create new appointment on ${dateStr} at ${timeStr}?`);
              if (confirmCreate) {
                // For now, just show a toast - in future could open a form
                toast.push({ 
                  message: `New appointment slot selected: ${dateStr} ${timeStr}`, 
                  type: 'info' 
                });
              }
            }}
          />
        </div>

        <button
          className={styles.availabilityBtn}
          onClick={() => navigate('/therapist/availability')}
        >
          ⚡ Manage Availability
        </button>

        <div className={styles.upcomingSection}>
          <h2>Upcoming Appointments</h2>
          {loading ? (
            <p>Loading appointments...</p>
          ) : upcoming.length === 0 ? (
            <p><em>No appointments scheduled.</em></p>
          ) : (
            <ul className={styles.upcomingList}>
              {upcoming.map((app) => (
                <li key={app.id} className={styles.appointmentCard}>
                  <strong>{app.date}</strong> at <strong>{app.time}</strong> <br />
                  Client: <span>{app.userId}</span> <br />
                  Status:
                  <span className={`${styles.badge} ${styles[app.status]}`}>{app.status}</span><br />
                  <button
                    className={styles.joinBtn}
                    onClick={() => handleStartVideo(app.id)}
                  >
                    Start Video Call
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className={styles.clientsSection}>
          <h2>Clients</h2>
          {clients.length === 0 ? (
            <p><em>No clients yet.</em></p>
          ) : (
            <ul className={styles.clientList}>
              {clients.map((c) => (
                <li key={c.id} className={styles.clientCard}>
                  <div className={styles.clientInfo}>
                    <img src={c.avatar || defaultAvatar} alt="client avatar" className={styles.clientAvatar} />
                    <div>
                      <strong>{c.name || c.email || c.id}</strong>
                      <div className={styles.clientEmail}>{c.email}</div>
                    </div>
                  </div>
                  <div>
                    <button onClick={() => openClientModal(c)}>View Appointments</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {clientModalOpen && selectedClient && (
          <div className={styles.modalOverlay}>
            <div className={styles.modalContent}>
              <h2>Appointments for {selectedClient.name || selectedClient.email || selectedClient.id}</h2>
              {clientAppointments.length === 0 ? (
                <p>No appointments for this client.</p>
              ) : (
                <ul className={styles.clientApptList}>
                  {clientAppointments.map((a) => (
                    <li key={a.id} className={styles.appointmentCardSmall}>
                      <div>
                        <strong>{a.date}</strong> at <strong>{a.time}</strong>
                        <div>Status: <span className={`${styles.badge} ${styles[a.status]}`}>{a.status}</span></div>
                      </div>
                      <div className={styles.apptActions}>
                        <button onClick={() => beginEditAppt(a)}>Edit</button>
                        <button onClick={() => cancelAppointment(a.id)}>Cancel</button>
                        <button onClick={() => completeAppointment(a.id)}>Mark Completed</button>
                      </div>

                      {editingApptId === a.id && (
                        <div className={styles.editForm}>
                          <input type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} />
                          <input type="time" value={editTime} onChange={(e) => setEditTime(e.target.value)} />
                          <select value={editStatus} onChange={(e) => setEditStatus(e.target.value)}>
                            <option value="pending">pending</option>
                            <option value="confirmed">confirmed</option>
                            <option value="started">started</option>
                            <option value="completed">completed</option>
                            <option value="cancelled">cancelled</option>
                          </select>
                          <div className={styles.modalButtons}>
                            <button onClick={() => saveAppointmentEdits(a.id)} disabled={apptSaving}>{apptSaving ? 'Saving...' : 'Save'}</button>
                            <button onClick={() => setEditingApptId(null)}>Close</button>
                          </div>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              <div className={styles.modalButtons}>
                <button onClick={closeClientModal}>Close</button>
              </div>
            </div>
          </div>
        )}
        </div>
        </div>
          {showSettings && (
            <div className={styles.modalOverlay}>
            <div className={styles.modalContent}>
              <h2>Edit Profile</h2>
              <input type="file" accept="image/*" onChange={handleUpload} />
              {uploadProgress > 0 && uploadProgress < 100 && <p>Uploading: {Math.round(uploadProgress)}%</p>}

              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full Name"
              />
              <textarea
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Your bio..."
              />
              <input
                type="text"
                value={specialization}
                onChange={(e) => setSpecialization(e.target.value)}
                placeholder="Specialization"
              />
              <input
                type="number"
                value={experience}
                onChange={(e) => setExperience(e.target.value)}
                placeholder="Years of experience"
              />
              <input
                type="text"
                value={certifications}
                onChange={(e) => setCertifications(e.target.value)}
                placeholder="Certifications (comma-separated)"
              />
              <input
                type="text"
                value={languages}
                onChange={(e) => setLanguages(e.target.value)}
                placeholder="Languages spoken (comma-separated)"
              />

              <div className={styles.modalButtons}>
                <button onClick={handleSaveProfile} disabled={saving}>
                  {saving ? 'Saving...' : 'Save Profile'}
                </button>
                <button onClick={() => setShowSettings(false)}>Cancel</button>
              </div>
            </div>
          </div>
        )}
      </div>
  );
};

export default TherapistDashboard;
