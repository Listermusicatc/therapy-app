import React, { useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import styles from '../styles/TherapistAvailability.module.scss';

const daysOfWeek = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const TherapistAvailability = () => {
  const [selectedDays, setSelectedDays] = useState<string[]>([]);
  const [timeSlots, setTimeSlots] = useState<{ [key: string]: { start: string; end: string }[] }>({});
  const [sessionType, setSessionType] = useState('Video Call');
  const [sessionDuration, setSessionDuration] = useState(30);
  const [maxSessions, setMaxSessions] = useState(3);
  const [saving, setSaving] = useState(false);

  const toggleDay = (day: string) => {
    if (selectedDays.includes(day)) {
      setSelectedDays(selectedDays.filter(d => d !== day));
      const updatedSlots = { ...timeSlots };
      delete updatedSlots[day];
      setTimeSlots(updatedSlots);
    } else {
      setSelectedDays([...selectedDays, day]);
      setTimeSlots({ ...timeSlots, [day]: [{ start: '', end: '' }] });
    }
  };

  const handleTimeChange = (day: string, index: number, field: 'start' | 'end', value: string) => {
    const slots = [...(timeSlots[day] || [])];
    slots[index][field] = value;
    setTimeSlots({ ...timeSlots, [day]: slots });
  };

  const addTimeSlot = (day: string) => {
    const slots = [...(timeSlots[day] || [])];
    slots.push({ start: '', end: '' });
    setTimeSlots({ ...timeSlots, [day]: slots });
  };

  const handleSave = async () => {
    const user = auth.currentUser;
    if (!user) return;
    setSaving(true);

    const profileRef = doc(db, 'therapists', user.uid);
    await updateDoc(profileRef, {
      availability: timeSlots,
      sessionType,
      sessionDuration,
      maxSessionsPerDay: maxSessions,
    });

    setSaving(false);
    alert('Availability saved successfully!');
  };

  return (
    <div className={styles.availabilityContainer}>
      <h2>Availability Settings</h2>

      <div className={styles.daysGrid}>
        {daysOfWeek.map(day => (
          <button
            key={day}
            className={selectedDays.includes(day) ? styles.activeDay : ''}
            onClick={() => toggleDay(day)}
          >
            {day}
          </button>
        ))}
      </div>

      {selectedDays.map(day => (
        <div key={day} className={styles.timeSlotsSection}>
          <h4>{day} Time Slots</h4>
          {timeSlots[day]?.map((slot, index) => (
            <div key={index} className={styles.timeSlotRow}>
              <input
                type="time"
                value={slot.start}
                onChange={(e) => handleTimeChange(day, index, 'start', e.target.value)}
              />
              <span>to</span>
              <input
                type="time"
                value={slot.end}
                onChange={(e) => handleTimeChange(day, index, 'end', e.target.value)}
              />
            </div>
          ))}
          <button
            type="button"
            className={styles.addSlotBtn}
            onClick={() => addTimeSlot(day)}
          >
            + Add Slot
          </button>
        </div>
      ))}

      <div className={styles.selectSection}>
        <label>
          Session Type:
          <select value={sessionType} onChange={(e) => setSessionType(e.target.value)}>
            <option>Video Call</option>
            <option>Text Chat</option>
            <option>Audio Call</option>
          </select>
        </label>

        <label>
          Session Duration (mins):
          <input
            type="number"
            min={15}
            value={sessionDuration}
            onChange={(e) => setSessionDuration(parseInt(e.target.value))}
          />
        </label>

        <label>
          Max Sessions per Day:
          <input
            type="number"
            min={1}
            value={maxSessions}
            onChange={(e) => setMaxSessions(parseInt(e.target.value))}
          />
        </label>
      </div>

      <button
        className={styles.saveBtn}
        onClick={handleSave}
        disabled={saving}
      >
        {saving ? 'Saving...' : 'Save Profile & Availability'}
      </button>
    </div>
  );
};

export default TherapistAvailability;
