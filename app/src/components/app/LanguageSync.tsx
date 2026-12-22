import { isLang } from "@doordelee/shared";
import { useEffect, useRef } from "react";
import { currentLang, setLanguage } from "@/i18n";
import { useAuth } from "@/lib/auth-context";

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
      // Firestore is already loaded here (the profile came from it); the import keeps it out of the shell chunk.
      void import("@/lib/user-lang").then(({ saveUserLang }) => saveUserLang(user.uid, currentLang()));
    }
  }, [user, profile]);
  return null;
}
