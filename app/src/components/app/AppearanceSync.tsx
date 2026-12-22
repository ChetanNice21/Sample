import { useEffect, useRef } from "react";
import { useAuth } from "@/lib/auth-context";
import { applyAppearance, isMode, isThemeId, setAppearance, storedAppearance, watchSystemMode } from "@/lib/theme";

/**
 * Keeps the colour theme per user. Applied from localStorage before React (index.html); here the saved profile wins once
 * at sign-in (the profile is already loaded, so no extra read), or the local choice is saved to it (one write).
 */
export function AppearanceSync() {
  const { user, profile } = useAuth();
  const synced = useRef<string | null>(null);
  useEffect(() => {
    applyAppearance(storedAppearance());
    return watchSystemMode();
  }, []);
  useEffect(() => {
    if (!user || !profile || synced.current === user.uid) return;
    synced.current = user.uid;
    if (isThemeId(profile.theme) && isMode(profile.themeMode)) {
      const local = storedAppearance();
      if (profile.theme !== local.theme || profile.themeMode !== local.mode) setAppearance({ theme: profile.theme, mode: profile.themeMode });
    } else {
      const a = storedAppearance();
      void import("@/lib/user-appearance").then(({ saveUserAppearance }) => saveUserAppearance(user.uid, a));
    }
  }, [user, profile]);
  return null;
}
