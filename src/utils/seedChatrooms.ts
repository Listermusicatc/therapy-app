import { db } from '../firebase';
import { doc, setDoc } from 'firebase/firestore';

export const seedChatrooms = async () => {
  const chatrooms = [
    {
      id: 'general',
      name: 'General Support',
      description: 'A space for all general discussions and emotional check-ins.',
    },
    {
      id: 'anxiety',
      name: 'Anxiety Support',
      description: 'Talk about anxiety, triggers, and calming strategies.',
    },
    {
      id: 'depression',
      name: 'Depression Support',
      description: 'A safe place to talk through hard days and dark thoughts.',
    },
    {
      id: 'lgbtq',
      name: 'LGBTQ+ Safe Space',
      description: 'Connect with others and share without judgment.',
    },
    {
      id: 'students',
      name: 'Students Chat',
      description: 'Uni, exams, roommates — vent and vibe with other students.',
    },
  ];

  for (const room of chatrooms) {
    const ref = doc(db, 'chatrooms', room.id);
    await setDoc(ref, {
      name: room.name,
      description: room.description,
    });
  }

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

  console.log('✅ Chatrooms and test therapist seeded');
};
