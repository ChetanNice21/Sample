import { initializeApp } from "firebase/app";
import { browserPopupRedirectResolver, connectAuthEmulator, indexedDBLocalPersistence, initializeAuth } from "firebase/auth";

/**
 * Firebase app and Auth only. Kept apart from Firestore (lib/firebase.ts, about 550 KB) so the first screen does not wait
 * for it: the shell loads this module after it renders, and Firestore only once someone is signed in (lib/auth.tsx).
 *
 * Dev: Auth and Firestore use the real dev project (a real Firestore rejects Auth-emulator tokens).
 * With no project configured, everything points at emulators (UI-only work such as /design-system).
 */
const env = import.meta.env;
const projectId = env.VITE_FIREBASE_PROJECT_ID || "demo-doordelee";
export const noProject = !env.VITE_FIREBASE_PROJECT_ID;

export const app = initializeApp({
  apiKey: env.VITE_FIREBASE_API_KEY || "demo-key",
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com`,
  projectId,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || `${projectId}.appspot.com`,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
});

// Users stay signed in across restarts (brief §3).
export const auth = initializeAuth(app, {
  persistence: indexedDBLocalPersistence,
  popupRedirectResolver: browserPopupRedirectResolver,
});

if (noProject) connectAuthEmulator(auth, `http://${location.hostname}:9099`, { disableWarnings: true });
