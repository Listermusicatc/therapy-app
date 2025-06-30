import { setDoc, doc } from 'firebase/firestore';
import { db } from '../firebase';

export const createUserMetadata = async (uid: string) => {
  const metaRef = doc(db, 'users', uid, 'metadata', 'notifications');
  await setDoc(metaRef, {
    unreadMessages: 0,
    unreadJournalEntries: 0,
  });
};
