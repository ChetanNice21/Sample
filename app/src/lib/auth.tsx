import type { CustomerLink, Member, UserProfile } from "@doordelee/shared";
import { onAuthStateChanged, type User } from "firebase/auth";
import { collection, collectionGroup, doc, onSnapshot, query, where } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AuthContext } from "./auth-context";
import { auth, db, functions } from "./firebase";

type UserData = { uid: string; profile: UserProfile | null; memberships: Member[]; links: CustomerLink[]; loaded: number };

/** Session plus the signed-in user's profile, memberships (owner/staff) and vendor links, all live. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [data, setData] = useState<UserData | null>(null);

  useEffect(() => onAuthStateChanged(auth, setUser), []);

  useEffect(() => {
    if (!user) return;
    const uid = user.uid;
    const patch = (bit: number, p: Partial<UserData>) =>
      setData((d) => {
        const base = d?.uid === uid ? d : { uid, profile: null, memberships: [], links: [], loaded: 0 };
        return { ...base, ...p, loaded: base.loaded | bit };
      });
    // Server side: record phoneVerified from the token and auto-link by verified phone. Best effort offline.
    httpsCallable(functions, "syncProfile")().catch(() => {});
    const unsubs = [
      onSnapshot(doc(db, "users", uid), (s) => patch(1, { profile: (s.data() as UserProfile | undefined) ?? null })),
      onSnapshot(query(collectionGroup(db, "members"), where("uid", "==", uid)), (s) =>
        patch(2, { memberships: s.docs.map((d) => d.data() as Member).filter((m) => m.status === "active") }),
      ),
      onSnapshot(collection(db, "users", uid, "links"), (s) => patch(4, { links: s.docs.map((d) => d.data() as CustomerLink) })),
    ];
    return () => unsubs.forEach((u) => u());
  }, [user]);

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
