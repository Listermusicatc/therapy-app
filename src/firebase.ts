
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
import { getAuth, setPersistence, browserLocalPersistence } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from 'firebase/storage';
import { getFunctions } from 'firebase/functions';


const firebaseConfig = {
  apiKey: "AIzaSyD6sW4NtIT7T7xkPDt9VUz24P_5sPjpItc",
  authDomain: "therapy-app-12920.firebaseapp.com",
  projectId: "therapy-app-12920",
  storageBucket: "therapy-app-12920.firebasestorage.app",
  messagingSenderId: "681013277542",
  appId: "1:681013277542:web:72e4f124f2e53dc88b8ea7",
  measurementId: "G-CPPN4G6GQD"
};


const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
setPersistence(auth, browserLocalPersistence).catch((error) => {
  console.error('Failed to set auth persistence:', error);
});
const db = getFirestore(app);
const storage = getStorage(app);
const functions = getFunctions(app, 'us-central1');

export { auth, db, storage, functions };
