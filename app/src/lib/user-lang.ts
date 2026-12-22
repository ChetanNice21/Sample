import { doc, setDoc } from "firebase/firestore";
import { db } from "./firebase";

/** Saves the screen language on the signed-in user's profile (one small write). The local choice is saved by setLanguage. */
export const saveUserLang = (uid: string, lang: string) => setDoc(doc(db, "users", uid), { lang }, { merge: true });
