import i18n from "i18next";
import { type Area, type Member } from "@doordelee/shared";
import { collection, doc, getDoc, getDocs, onSnapshot } from "firebase/firestore";
import { useEffect, useState } from "react";
import { Navigate, useParams } from "react-router";
import { useAuth } from "@/lib/auth-context";
import { auth, db } from "@/lib/firebase";
import { StaffRouteView } from "./StaffRouteView";

/** Staff Today (D6 / ST_d): only the assigned route, Delivered / Not delivered / Undo, no rates, dues or earnings. */
export default function StaffTodayPage() {
  const { bid = "" } = useParams();
  const { memberships, ready } = useAuth();
  const uid = auth.currentUser?.uid ?? "";
  const cached = memberships.find((m) => m.businessId === bid && m.role === "staff");
  // The helper's own member doc, live: a route change or a takeover by the owner shows up without a reload (1 doc).
  const [live, setLive] = useState<Member | null>(null);
  const [areas, setAreas] = useState<(Area & { id: string })[]>([]);
  const [profile, setProfile] = useState<{ tz: string; name: string; ownerUid: string | null }>({ tz: "Asia/Kolkata", name: cached?.businessName ?? "", ownerUid: null });

  useEffect(() => {
    if (!uid) return;
    return onSnapshot(doc(db, "businesses", bid, "members", uid), (s) => s.exists() && setLive(s.data() as Member));
  }, [bid, uid]);
  useEffect(() => {
    void getDoc(doc(db, "businesses", bid, "public", "profile")).then((s) => {
      if (s.exists()) setProfile({ tz: s.get("tz") ?? "Asia/Kolkata", name: s.get("name") ?? "", ownerUid: s.get("ownerUid") ?? null });
    });
    void getDocs(collection(db, "businesses", bid, "areas")).then((s) => setAreas(s.docs.map((a) => ({ id: a.id, ...(a.data() as Area) })).sort((a, b) => a.routeOrder - b.routeOrder)));
  }, [bid]);

  const member = live ?? cached;
  if (!ready) return null;
  if (!member || member.status !== "active") return <Navigate to="/switch" replace />;
  return (
    <StaffRouteView
      bid={bid}
      uid={uid}
      mode="staff"
      actorName={member.name ?? auth.currentUser?.displayName ?? i18n.t("today:helperName")}
      helperName={member.name ?? ""}
      bizName={profile.name || member.businessName || ""}
      areaIds={member.areaIds ?? []}
      areas={areas}
      tz={profile.tz}
      ownerUid={profile.ownerUid}
      takeoverDate={member.takeoverDate ?? null}
    />
  );
}
