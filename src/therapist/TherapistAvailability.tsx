import React, { useState, useEffect } from 'react';
import { doc, updateDoc, getDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import styles from '../styles/TherapistAvailability.module.scss';

const daysOfWeek = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const timeSlots = [
  '06:00', '06:30', '07:00', '07:30', '08:00', '08:30', '09:00', '09:30',
  '10:00', '10:30', '11:00', '11:30', '12:00', '12:30', '13:00', '13:30',
  '14:00', '14:30', '15:00', '15:30', '16:00', '16:30', '17:00', '17:30',
  '18:00', '18:30', '19:00', '19:30', '20:00', '20:30', '21:00', '21:30',
  '22:00'
];

const TherapistAvailability = () => {
  const [availability, setAvailability] = useState<{ [key: string]: string[] }>({});
  const [sessionType, setSessionType] = useState('Video Call');
  const [sessionDuration, setSessionDuration] = useState(60);
  const [maxSessions, setMaxSessions] = useState(5);
  const [bufferTime, setBufferTime] = useState(15);
  const [timezone] = useState(Intl.DateTimeFormat().resolvedOptions().timeZone);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadAvailability = async () => {
      const user = auth.currentUser;
      if (!user) return;

      const profileRef = doc(db, 'therapists', user.uid);
      const snap = await getDoc(profileRef);
      if (snap.exists()) {
        const data = snap.data();
        
        // Convert time ranges back to individual time slots for component state
        const timeSlotsAvailability: { [key: string]: string[] } = {};
        if (data.availability) {
          Object.entries(data.availability).forEach(([day, ranges]: [string, any]) => {
            const slots: string[] = [];
            ranges.forEach((range: { start: string; end: string }) => {
              const [startHour, startMin] = range.start.split(':').map(Number);
              const [endHour, endMin] = range.end.split(':').map(Number);
              
              let currentHour = startHour;
              let currentMin = startMin;
              
              while (currentHour < endHour || (currentHour === endHour && currentMin < endMin)) {
                const timeStr = `${currentHour.toString().padStart(2, '0')}:${currentMin.toString().padStart(2, '0')}`;
                slots.push(timeStr);
                
                currentMin += 30; // 30-minute slots
                if (currentMin >= 60) {
                  currentMin = 0;
                  currentHour++;
                }
              }
            });
            timeSlotsAvailability[day] = slots;
          });
        }
        
        setAvailability(timeSlotsAvailability);
        setSessionType(data.sessionType || 'Video Call');
        setSessionDuration(data.sessionDuration || 60);
        setMaxSessions(data.maxSessionsPerDay || 5);
        setBufferTime(data.bufferTime || 15);
      }
      setLoading(false);
    };

    loadAvailability();
  }, []);

  const toggleTimeSlot = (day: string, time: string) => {
    const daySlots = availability[day] || [];
    const updatedSlots = daySlots.includes(time)
      ? daySlots.filter(t => t !== time)
      : [...daySlots, time].sort();

    setAvailability({ ...availability, [day]: updatedSlots });
  };

  const copyDay = (fromDay: string, toDay: string) => {
    setAvailability({ ...availability, [toDay]: [...(availability[fromDay] || [])] });
  };

  const clearDay = (day: string) => {
    const updated = { ...availability };
    delete updated[day];
    setAvailability(updated);
  };

  const applyPreset = (preset: string) => {
    const newAvailability = { ...availability };

    switch (preset) {
      case 'weekdays':
        ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].forEach(day => {
          newAvailability[day] = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '14:00', '14:30', '15:00', '15:30', '16:00', '16:30'];
        });
        break;
      case 'weekends':
        ['Saturday', 'Sunday'].forEach(day => {
          newAvailability[day] = ['10:00', '10:30', '11:00', '11:30', '12:00', '12:30', '13:00', '13:30', '14:00', '14:30'];
        });
        break;
      case 'evenings':
        daysOfWeek.forEach(day => {
          newAvailability[day] = ['18:00', '18:30', '19:00', '19:30', '20:00', '20:30'];
        });
        break;
      case 'clear':
        Object.keys(newAvailability).forEach(day => delete newAvailability[day]);
        break;
    }

    setAvailability(newAvailability);
  };

  const handleSave = async () => {
    const user = auth.currentUser;
    if (!user) return;
    setSaving(true);

    // Convert time slots to time ranges for storage
    const timeRanges: { [key: string]: { start: string; end: string }[] } = {};
    Object.entries(availability).forEach(([day, slots]) => {
      if (slots.length === 0) return;

      const sortedSlots = slots.sort();
      const ranges: { start: string; end: string }[] = [];
      let start = sortedSlots[0];
      let prev = sortedSlots[0];

      for (let i = 1; i < sortedSlots.length; i++) {
        const current = sortedSlots[i];
        const prevTime = new Date(`2000-01-01T${prev}`);
        const currentTime = new Date(`2000-01-01T${current}`);
        const diff = (currentTime.getTime() - prevTime.getTime()) / (1000 * 60);

        if (diff > 30) {
          // Gap found, save previous range
          const endTime = new Date(prevTime.getTime() + 30 * 60 * 1000);
          ranges.push({
            start,
            end: endTime.toTimeString().slice(0, 5)
          });
          start = current;
        }
        prev = current;
      }

      // Add final range
      const endTime = new Date(`2000-01-01T${prev}`);
      endTime.setMinutes(endTime.getMinutes() + 30);
      ranges.push({
        start,
        end: endTime.toTimeString().slice(0, 5)
      });

      timeRanges[day] = ranges;
    });

    const profileRef = doc(db, 'therapists', user.uid);
    await updateDoc(profileRef, {
      availability: timeRanges,
      sessionType,
      sessionDuration,
      maxSessionsPerDay: maxSessions,
      bufferTime,
    });

    setSaving(false);
    alert('Availability saved successfully!');
  };

  if (loading) {
    return <div className={styles.loading}>Loading availability...</div>;
  }

  return (
    <div className={styles.availabilityContainer}>
        <div className={styles.header}>
          <h2>🕒 Set Your Availability</h2>
          <p>Click on time slots to toggle your availability. Clients can only book during your available times.</p>
          <div className={styles.timezone}>
            <strong>Timezone:</strong> {timezone}
          </div>
          <div className={styles.hint}>
            💡 <strong>Tip:</strong> Click and hold to select multiple slots quickly
          </div>
        </div>

        <div className={styles.presets}>
          <h3>Quick Presets</h3>
          <div className={styles.presetButtons}>
            <button onClick={() => applyPreset('weekdays')}>Weekdays 9AM-5PM</button>
            <button onClick={() => applyPreset('weekends')}>Weekends 10AM-3PM</button>
            <button onClick={() => applyPreset('evenings')}>Evenings 6PM-9PM</button>
            <button onClick={() => applyPreset('clear')}>Clear All</button>
          </div>
        </div>

        <div className={styles.calendar}>
          <div className={styles.timeColumn}>
            <div className={styles.timeHeader}>Time</div>
            {timeSlots.map(time => (
              <div key={time} className={styles.timeSlot}>
                {time}
              </div>
            ))}
          </div>

          {daysOfWeek.map(day => (
            <div key={day} className={styles.dayColumn}>
              <div className={styles.dayHeader}>
                <span>{day}</span>
                <div className={styles.dayActions}>
                  <button onClick={() => copyDay(day, daysOfWeek[(daysOfWeek.indexOf(day) + 1) % 7])}>→</button>
                  <button onClick={() => clearDay(day)}>✕</button>
                </div>
              </div>
              {timeSlots.map(time => {
                const isAvailable = availability[day]?.includes(time);
                return (
                  <div
                    key={time}
                    className={`${styles.timeCell} ${isAvailable ? styles.available : ''}`}
                    onClick={() => toggleTimeSlot(day, time)}
                  >
                    {isAvailable && '✓'}
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        <div className={styles.settings}>
          <h3>Session Settings</h3>
          <div className={styles.settingsGrid}>
            <label>
              Session Type:
              <select value={sessionType} onChange={(e) => setSessionType(e.target.value)}>
                <option>Video Call</option>
                <option>Audio Call</option>
                <option>Text Chat</option>
                <option>In-Person</option>
              </select>
            </label>

            <label>
              Session Duration:
              <select value={sessionDuration} onChange={(e) => setSessionDuration(parseInt(e.target.value))}>
                <option value={30}>30 minutes</option>
                <option value={45}>45 minutes</option>
                <option value={60}>1 hour</option>
                <option value={90}>1.5 hours</option>
                <option value={120}>2 hours</option>
              </select>
            </label>

            <label>
              Max Sessions per Day:
              <input
                type="number"
                min={1}
                max={20}
                value={maxSessions}
                onChange={(e) => setMaxSessions(parseInt(e.target.value))}
              />
            </label>

            <label>
              Buffer Time (minutes):
              <select value={bufferTime} onChange={(e) => setBufferTime(parseInt(e.target.value))}>
                <option value={0}>No buffer</option>
                <option value={10}>10 minutes</option>
                <option value={15}>15 minutes</option>
                <option value={30}>30 minutes</option>
              </select>
              <small>Time between appointments for breaks</small>
            </label>
          </div>
        </div>

        <div className={styles.saveSection}>
          <button
            className={styles.saveBtn}
            onClick={handleSave}
            disabled={saving}
          >
            {saving ? '💾 Saving...' : '💾 Save Availability'}
          </button>
        </div>
      </div>
  );
};

export default TherapistAvailability;
