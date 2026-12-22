/**
 * Performance: Firebase is not in the first download. Auth (about 40 KB gzip) loads right after the first paint;
 * Firestore (about 180 KB gzip) only when a user is signed in. A device that was signed in last time starts both
 * downloads at once instead of one after the other. The hint only decides what to download early, never who is signed in.
 */
const HINT = "dd.signedIn";

function readHint(): boolean {
  try {
    return localStorage.getItem(HINT) === "1";
  } catch {
    return false;
  }
}

export function writeSignedInHint(on: boolean) {
  try {
    if (on) localStorage.setItem(HINT, "1");
    else localStorage.removeItem(HINT);
  } catch {
    /* storage blocked */
  }
}

/** True when this device was signed in last time (read once at start). */
export const wasSignedIn = typeof window !== "undefined" && readHint();
