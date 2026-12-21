import { initializeApp } from "firebase/app";
import {
  browserPopupRedirectResolver,
  connectAuthEmulator,
  indexedDBLocalPersistence,
  initializeAuth,
} from "firebase/auth";
import {
  connectFirestoreEmulator,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from "firebase/firestore";
import { connectFunctionsEmulator, getFunctions } from "firebase/functions";
import { connectStorageEmulator, getStorage } from "firebase/storage";
import { features } from "@/config/features";

const env = import.meta.env;
const projectId = env.VITE_FIREBASE_PROJECT_ID || "demo-doordelee";
/**
 * Dev: Auth, Firestore and Storage use the real dev project (a real Firestore rejects
 * Auth-emulator tokens). Cloud Functions are off in Phase 1 (features.functions); when on,
 * VITE_EMULATE_FUNCTIONS points them at the local emulator.
 * With no project configured, everything points at emulators (UI-only work such as /design-system).
 */
const noProject = !env.VITE_FIREBASE_PROJECT_ID;
const emulateFunctions = features.functions && (noProject || env.VITE_EMULATE_FUNCTIONS === "true");
export const FUNCTIONS_REGION = "asia-south1";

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

// Offline first: every read is cached on the device and writes queue until the network returns.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

export const functions = getFunctions(app, FUNCTIONS_REGION);
export const storage = getStorage(app);

const host = location.hostname;
if (noProject) {
  connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
  connectFirestoreEmulator(db, host, 8080);
  connectStorageEmulator(storage, host, 9199);
}
if (emulateFunctions) connectFunctionsEmulator(functions, host, 5001);
