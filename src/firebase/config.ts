import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
// Only public Firebase Web SDK values may have the VITE_ prefix.
const env = (import.meta as any).env;
const firebaseConfig = {
  apiKey: String(env.VITE_FIREBASE_API_KEY || ''),
  authDomain: String(env.VITE_FIREBASE_AUTH_DOMAIN || ''),
  projectId: String(env.VITE_FIREBASE_PROJECT_ID || ''),
  storageBucket: String(env.VITE_FIREBASE_STORAGE_BUCKET || ''),
  messagingSenderId: String(env.VITE_FIREBASE_MESSAGING_SENDER_ID || ''),
  appId: String(env.VITE_FIREBASE_APP_ID || ''),
};
if (!firebaseConfig.apiKey || !firebaseConfig.projectId || !firebaseConfig.appId) {
  throw new Error('Firebase client configuration is missing. Configure the public VITE_FIREBASE_* values.');
}
export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
if (app.options.projectId !== firebaseConfig.projectId) {
  throw new Error('Firebase project changed. Restart the app to close the previous session.');
}
// The web app talks to Firestore only through the Aura API, so the Firestore
// SDK is not loaded in the browser. That keeps a large unused library out of
// the first download.
export const auth = getAuth(app);
