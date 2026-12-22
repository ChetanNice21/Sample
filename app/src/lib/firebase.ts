import { connectFirestoreEmulator, initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from "firebase/firestore";
import { app, auth, noProject } from "./firebase-app";

/**
 * Firestore. Screens import `db` from here as before; this module (and the Firestore SDK) is a separate chunk that
 * loads with the first signed-in screen, not with the app shell. App and Auth live in lib/firebase-app.ts.
 * Cloud Functions are off (features.functions); lib/auth-data.ts loads them on demand when the flag is on.
 * Cloud Storage is not used (Spark plan, LATER.md).
 */
export { app, auth };

// Offline first: every read is cached on the device and writes queue until the network returns.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

if (noProject) connectFirestoreEmulator(db, location.hostname, 8080);
