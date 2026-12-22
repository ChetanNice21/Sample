import type { CustomerLink, Member, UserProfile } from "@doordelee/shared";
import type { User } from "firebase/auth";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AuthContext } from "./auth-context";
import type { UserDataPatch } from "./auth-data";
import { wasSignedIn, writeSignedInHint } from "./auth-hint";
import { needsEmailVerification } from "./email-auth";
import { tryStaleReload } from "./stale-chunk";

type UserData = { uid: string; profile: UserProfile | null; memberships: Member[]; links: CustomerLink[]; loaded: number };

const loadAuth = () => import("./firebase-app");
const loadUserData = () => import("./auth-data");
const hinted = wasSignedIn;
if (hinted) {
  void loadAuth();
  void loadUserData();
}

/**
 * Runs `use` with a lazily loaded module. If the download fails (flaky network, or a release replaced the file), the
 * page reloads once when online (lib/stale-chunk.ts guards against loops); otherwise it retries with a growing pause, so
 * the app never stays blank waiting for a session that cannot load.
 */
function loadThen<T>(load: () => Promise<T>, use: (m: T) => void, isDead: () => boolean, attempt = 0): void {
  load().then(
    (m) => {
      if (!isDead()) use(m);
    },
    () => {
      if (isDead() || tryStaleReload()) return;
      setTimeout(() => {
        if (!isDead()) loadThen(load, use, isDead, attempt + 1);
      }, Math.min(30_000, 2_000 * 2 ** attempt));
    },
  );
}

/** "/" and the public screens that render without the session. Protected screens always start Auth at once. */
const MAY_DEFER_AUTH = /^\/(welcome|pay|design-system)?(\/|$)/;

/**
 * Starts Auth now, unless this device was not signed in last time and the first screen is "/" (which then almost
 * always leads to Welcome, prefetched by routes.tsx) or a public screen (Welcome, Pay): then just after the first paint,
 * so Auth does not compete with that screen's download.
 */
function whenAuthDue(run: () => void): () => void {
  if (hinted || !MAY_DEFER_AUTH.test(location.pathname) || typeof requestIdleCallback !== "function") {
    const t = setTimeout(run, 0);
    return () => clearTimeout(t);
  }
  let id = 0;
  const idle = () => (id = requestIdleCallback(run, { timeout: 1000 }));
  if (document.readyState === "complete") idle();
  else addEventListener("load", idle, { once: true });
  return () => {
    removeEventListener("load", idle);
    if (id) cancelIdleCallback(id);
  };
}

/** Session plus the signed-in user's profile, memberships (owner/staff) and vendor links, all live. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [data, setData] = useState<UserData | null>(null);
  // An unverified email + password account may read nothing (firestore.rules), so its data is not watched until the
  // email is verified. onIdTokenChanged (not onAuthStateChanged) sees the fresh token "I have verified" fetches.
  const [gated, setGated] = useState(false);

  useEffect(() => {
    let unsub: (() => void) | null = null;
    let dead = false;
    const cancel = whenAuthDue(() =>
      loadThen(
        () => Promise.all([loadAuth(), import("firebase/auth")]),
        ([{ auth }, { onIdTokenChanged }]) => {
          unsub = onIdTokenChanged(auth, (u) => {
            writeSignedInHint(!!u);
            setUser(u);
            setGated(needsEmailVerification(u));
          });
        },
        () => dead,
      ),
    );
    return () => {
      dead = true;
      cancel();
      unsub?.();
    };
  }, []);

  useEffect(() => {
    if (!user || gated) return;
    const uid = user.uid;
    const patch = (bit: number, p: UserDataPatch) =>
      setData((d) => {
        const base = d?.uid === uid ? d : { uid, profile: null, memberships: [], links: [], loaded: 0 };
        return { ...base, ...p, loaded: base.loaded | bit };
      });
    let unsub: (() => void) | null = null;
    let dead = false;
    loadThen(
      loadUserData,
      ({ watchUserData }) => {
        unsub = watchUserData(user, patch);
      },
      () => dead,
    );
    return () => {
      dead = true;
      unsub?.();
    };
  }, [user, gated]);

  const value = useMemo(() => {
    const d = user && data?.uid === user.uid ? data : null;
    return {
      user,
      profile: d?.profile ?? null,
      memberships: d?.memberships ?? [],
      links: d?.links ?? [],
      ready: user === null || d?.loaded === 7,
    };
  }, [user, data]);
  return <AuthContext value={value}>{children}</AuthContext>;
}
