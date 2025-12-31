"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.cancelPastAppointments = void 0;
const functions = __importStar(require("firebase-functions"));
const admin = __importStar(require("firebase-admin"));
// NOTE: This is an example Cloud Function. Deploy it to your Firebase project
// using `firebase deploy --only functions` after adding it to your functions package.
if (!admin.apps.length) {
    admin.initializeApp();
}
const db = admin.firestore();
// Runs every hour and cancels past pending/confirmed appointments
exports.cancelPastAppointments = functions.pubsub.schedule('every 60 minutes').onRun(async (context) => {
    const snapshot = await db.collection('appointments')
        .where('status', 'in', ['pending', 'confirmed'])
        .get();
    const batch = db.batch();
    let count = 0;
    snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        if (!data.date || !data.time)
            return;
        // Expect ISO date and time or separate fields. Try to construct a JS Date.
        const iso = `${data.date}T${data.time}`;
        const d = new Date(iso);
        if (isNaN(d.getTime()))
            return;
        if (d.getTime() < Date.now()) {
            batch.update(docSnap.ref, { status: 'cancelled', cancelledAt: admin.firestore.FieldValue.serverTimestamp() });
            count++;
        }
    });
    if (count === 0) {
        return { message: 'No appointments to cancel' };
    }
    await batch.commit();
    return { message: 'Cancelled past appointments' };
});
//# sourceMappingURL=scheduledCancel.js.map