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

  console.log('✅ Chatrooms seeded');
};
