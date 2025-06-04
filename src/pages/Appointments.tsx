import React, { useState } from 'react';
import Layout from '../components/Layout';
import { Calendar, dateFnsLocalizer } from 'react-big-calendar';
import { format, parse, startOfWeek, getDay } from 'date-fns';
import 'react-big-calendar/lib/css/react-big-calendar.css';
import styles from '../styles/Appointments.module.scss';

// For date-fns localization
const locales = {
  'en-US': require('date-fns/locale/en-US'),
};

const localizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek,
  getDay,
  locales,
});

// Mock events (this would come from Firestore later)
const events = [
  {
    title: 'Available Slot',
    start: new Date(2024, 5, 10, 14, 0), // June 10, 2024 at 2:00 PM
    end: new Date(2024, 5, 10, 15, 0),   // 3:00 PM
  },
  {
    title: 'Available Slot',
    start: new Date(2024, 5, 11, 10, 0), // June 11, 10:00 AM
    end: new Date(2024, 5, 11, 11, 0),
  },
];

const Appointments = () => {
  const [selectedSlot, setSelectedSlot] = useState<{ start: Date; end: Date } | null>(null);

  const handleConfirmBooking = () => {
    console.log('Booking confirmed for:', selectedSlot);
    alert(`Appointment booked for: ${selectedSlot?.start.toLocaleString()}`);
    setSelectedSlot(null);
  };

  return (
    <Layout>
      <div className={styles.appointmentsPage}>
        <h1>Book an Appointment</h1>

        <Calendar
          localizer={localizer}
          events={events}
          startAccessor="start"
          endAccessor="end"
          style={{ height: 600 }}
          selectable
          onSelectSlot={(slotInfo: { start: Date; end: Date }) => {
            setSelectedSlot(slotInfo);
          }}
          onSelectEvent={(event: { title: string; start: Date; end: Date }) => {
            alert(`You selected event: ${event.title}`);
          }}
        />

        {selectedSlot && (
          <div className={styles.modalOverlay}>
            <div className={styles.modalContent}>
              <h2>Confirm Appointment</h2>
              <p>
                Date: {selectedSlot.start.toLocaleDateString()}<br />
                Time: {selectedSlot.start.toLocaleTimeString()} - {selectedSlot.end.toLocaleTimeString()}
              </p>
              <button onClick={handleConfirmBooking}>Confirm</button>
              <button onClick={() => setSelectedSlot(null)}>Cancel</button>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
};

export default Appointments;
