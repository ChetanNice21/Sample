import { doc, setDoc } from "firebase/firestore";
import { db } from "./firebase";
import type { Appearance } from "./theme";

/** Saves the colour theme and mode on the signed-in user's own profile (one small write). The local copy is saved by setAppearance. */
export const saveUserAppearance = (uid: string, a: Appearance) => setDoc(doc(db, "users", uid), { theme: a.theme, themeMode: a.mode }, { merge: true });
