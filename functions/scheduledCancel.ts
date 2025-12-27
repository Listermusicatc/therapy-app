import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';

// NOTE: This is an example Cloud Function. Deploy it to your Firebase project
// using `firebase deploy --only functions` after adding it to your functions package.

admin.initializeApp();
const db = admin.firestore();

// Runs every hour and cancels past pending/confirmed appointments
export const cancelPastAppointments = functions.pubsub.schedule('every 60 minutes').onRun(async (context) => {
  const now = admin.firestore.Timestamp.now();
  const snapshot = await db.collection('appointments')
    .where('status', 'in', ['pending', 'confirmed'])
    .get();

  const batch = db.batch();
  snapshot.forEach((docSnap) => {
    const data = docSnap.data();
    if (!data.date || !data.time) return;
    // Expect ISO date and time or separate fields. Try to construct a JS Date.
    const iso = `${data.date}T${data.time}`;
    const d = new Date(iso);
    if (isNaN(d.getTime())) return;
    if (d.getTime() < Date.now()) {
      batch.update(docSnap.ref, { status: 'cancelled', cancelledAt: admin.firestore.FieldValue.serverTimestamp() });
    }
  });

  if (!batch._ops || batch._ops.length === 0) {
    return { message: 'No appointments to cancel' };
  }

  await batch.commit();
  return { message: 'Cancelled past appointments' };
});
