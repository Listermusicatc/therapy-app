import { db } from '../firebase';
import { doc, setDoc } from 'firebase/firestore';

export const seedTestData = async () => {
  // Seed a test therapist with availability
  const testTherapistId = 'test-therapist-123';
  await setDoc(doc(db, 'therapists', testTherapistId), {
    id: testTherapistId,
    name: 'Dr. Sarah Johnson',
    email: 'sarah@example.com',
    experience: '10 years',
    specialties: ['Anxiety', 'Depression', 'CBT'],
    bio: 'Experienced therapist specializing in cognitive behavioral therapy.',
    languages: ['English'],
    certifications: ['Licensed Clinical Psychologist'],
    availability: {
      'Monday': [{ start: '09:00', end: '12:00' }, { start: '14:00', end: '17:00' }],
      'Tuesday': [{ start: '09:00', end: '12:00' }, { start: '14:00', end: '17:00' }],
      'Wednesday': [{ start: '09:00', end: '12:00' }, { start: '14:00', end: '17:00' }],
      'Thursday': [{ start: '09:00', end: '12:00' }, { start: '14:00', end: '17:00' }],
      'Friday': [{ start: '09:00', end: '12:00' }],
      'Saturday': [{ start: '10:00', end: '14:00' }],
      'Sunday': []
    },
    sessionType: 'Video Call',
    sessionDuration: 60,
    maxSessionsPerDay: 5,
    createdAt: new Date(),
  });

  await setDoc(doc(db, 'users', testTherapistId), {
    role: 'therapist',
    email: 'sarah@example.com',
  });

  console.log('✅ Test therapist seeded');
};