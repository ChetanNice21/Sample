import type { CustomerLink, Member, UserProfile } from "@doordelee/shared";
import type { User } from "firebase/auth";
import { collection, collectionGroup, doc, onSnapshot, query, serverTimestamp, setDoc, where } from "firebase/firestore";
import { features } from "@/config/features";
import { app, db } from "./firebase";

/** Bits of `loaded`: 1 profile, 2 memberships, 4 links. */
export type UserDataPatch = { profile?: UserProfile | null; memberships?: Member[]; links?: CustomerLink[] };

/**
 * The signed-in user's profile, memberships (owner/staff) and vendor links, live. Loaded by lib/auth.tsx only once a
 * user is signed in, so signed-out screens never download Firestore. Returns the unsubscribe.
 */
export function watchUserData(user: User, patch: (bit: number, p: UserDataPatch) => void): () => void {
  const uid = user.uid;
  // Phase 2+: the server records phoneVerified from the token and auto-links by verified phone.
  if (features.functions) {
    void import("./functions").then(({ callSyncProfile }) => callSyncProfile(app)).catch(() => {});
  }
  let created = false;
  const unsubs = [
    onSnapshot(doc(db, "users", uid), { includeMetadataChanges: true }, (s) => {
      // First sign-in: create the profile once the server confirms it does not exist.
      if (!s.exists() && !s.metadata.fromCache && !created) {
        created = true;
        void setDoc(doc(db, "users", uid), {
          displayName: user.displayName ?? null,
          phone: null,
          phoneVerified: false,
          lastRole: null,
          lastBusinessId: null,
          createdAt: serverTimestamp(),
        });
      }
      patch(1, { profile: (s.data() as UserProfile | undefined) ?? null });
    }),
    onSnapshot(query(collectionGroup(db, "members"), where("uid", "==", uid)), (s) =>
      patch(2, { memberships: s.docs.map((d) => d.data() as Member).filter((m) => m.status === "active") }),
    ),
    onSnapshot(collection(db, "users", uid, "links"), (s) => patch(4, { links: s.docs.map((d) => d.data() as CustomerLink) })),
  ];
  return () => unsubs.forEach((u) => u());
}
