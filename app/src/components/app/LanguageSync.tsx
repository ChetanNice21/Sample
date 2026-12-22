import { isLang } from "@doordelee/shared";
import { doc, setDoc } from "firebase/firestore";
import { useEffect, useRef } from "react";
import { currentLang, setLanguage } from "@/i18n";
import { useAuth } from "@/lib/auth-context";
import { db } from "@/lib/firebase";

/** Keeps the screen language per user: a saved choice on the profile wins on a new device; otherwise the current choice is saved to it. One write only when it differs. */
export function LanguageSync() {
  const { user, profile } = useAuth();
  const synced = useRef<string | null>(null);
  useEffect(() => {
    if (!user || !profile || synced.current === user.uid) return;
    synced.current = user.uid;
    if (isLang(profile.lang)) {
      if (profile.lang !== currentLang()) void setLanguage(profile.lang);
    } else {
      void setDoc(doc(db, "users", user.uid), { lang: currentLang() }, { merge: true });
    }
  }, [user, profile]);
  return null;
}

/** Saves a language switch made while signed in (Settings). Local choice is saved by setLanguage itself. */
export const saveUserLang = (uid: string, lang: string) => setDoc(doc(db, "users", uid), { lang }, { merge: true });
