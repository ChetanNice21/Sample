import type { FirebaseApp } from "firebase/app";
import { connectFunctionsEmulator, getFunctions, httpsCallable, type Functions } from "firebase/functions";

/** Cloud Functions client, only loaded when features.functions is on (off on the Spark plan). */
const REGION = "asia-south1";
let instance: Functions | null = null;

function functionsFor(app: FirebaseApp): Functions {
  if (instance) return instance;
  instance = getFunctions(app, REGION);
  const env = import.meta.env;
  if (!env.VITE_FIREBASE_PROJECT_ID || env.VITE_EMULATE_FUNCTIONS === "true") connectFunctionsEmulator(instance, location.hostname, 5001);
  return instance;
}

export const callSyncProfile = (app: FirebaseApp) => httpsCallable(functionsFor(app), "syncProfile")();
