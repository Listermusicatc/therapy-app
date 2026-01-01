import { db } from '../firebase';
import { doc, setDoc } from 'firebase/firestore';

export const seedChatrooms = async () => {
  const chatrooms = [
    {
      id: 'general',
      name: 'General Support',
      description: 'A space for all general discussions and emotional check-ins.',
      icon: '💬',
      topic: 'support',
      color: '#667eea',
      memberCount: 0
    },
    {
      id: 'anxiety',
      name: 'Anxiety Support',
      description: 'Talk about anxiety, triggers, and calming strategies.',
      icon: '🌊',
      topic: 'support',
      color: '#84fab0',
      memberCount: 0
    },
    {
      id: 'depression',
      name: 'Depression Support',
      description: 'A safe place to talk through hard days and dark thoughts.',
      icon: '🌙',
      topic: 'support',
      color: '#a8c0ff',
      memberCount: 0
    },
    {
      id: 'lgbtq',
      name: 'LGBTQ+ Safe Space',
      description: 'Connect with others and share without judgment.',
      icon: '🏳️‍🌈',
      topic: 'community',
      color: '#f093fb',
      memberCount: 0
    },
    {
      id: 'students',
      name: 'Students Chat',
      description: 'Uni, exams, roommates — vent and vibe with other students.',
      icon: '📚',
      topic: 'academic',
      color: '#4facfe',
      memberCount: 0
    },
    {
      id: 'meditation',
      name: 'Meditation & Mindfulness',
      description: 'Share techniques, experiences, and find your inner peace.',
      icon: '🧘',
      topic: 'wellness',
      color: '#43e97b',
      memberCount: 0
    },
    {
      id: 'relationships',
      name: 'Relationships & Dating',
      description: 'Navigate love, friendships, and family dynamics together.',
      icon: '💝',
      topic: 'support',
      color: '#fa709a',
      memberCount: 0
    },
    {
      id: 'creativity',
      name: 'Creative Expression',
      description: 'Share art, writing, music, and creative outlets for healing.',
      icon: '🎨',
      topic: 'wellness',
      color: '#ffd89b',
      memberCount: 0
    },
    {
      id: 'grief',
      name: 'Grief & Loss',
      description: 'A compassionate space for those processing loss and grief.',
      icon: '🕊️',
      topic: 'support',
      color: '#c471f5',
      memberCount: 0
    },
    {
      id: 'workplace',
      name: 'Workplace Wellness',
      description: 'Discuss work stress, burnout, and professional boundaries.',
      icon: '💼',
      topic: 'community',
      color: '#667eea',
      memberCount: 0
    }
  ];

  for (const room of chatrooms) {
    const ref = doc(db, 'chatrooms', room.id);
    await setDoc(ref, {
      name: room.name,
      description: room.description,
      icon: room.icon,
      topic: room.topic,
      color: room.color,
      memberCount: room.memberCount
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
