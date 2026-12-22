import { today as todayKey } from "@doordelee/shared";
import { ArrowLeft, UserCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { EmptyState } from "@/components/app/EmptyState";
import { Button } from "@/components/ui/button";
import { useOwner } from "@/features/owner/owner-context";
import { StaffRouteView } from "@/features/today/StaffRouteView";
import { auth } from "@/lib/firebase";
import { loadHelpers, takeOverRoute, type Helper } from "./data";

/**
 * The owner covering a helper's route for the day. Same cards as the helper's screen, marks are the owner's
 * (history says who). While it lasts the helper's marks are refused by the rules; "Give back" ends it.
 */
export default function RouteTakeoverPage() {
  const { t } = useTranslation(["staff", "common", "shared"]);
  const { uid: helperUid = "" } = useParams();
  const { base } = useOwner();
  const navigate = useNavigate();
  const today = todayKey(base.tz);
  const [helper, setHelper] = useState<Helper | null | "error">(null);
  const [busy, setBusy] = useState(false);
  const me = auth.currentUser;

  useEffect(() => {
    void loadHelpers(base.bid)
      .then((l) => setHelper(l.find((h) => h.uid === helperUid) ?? "error"))
      .catch(() => setHelper("error"));
  }, [base.bid, helperUid]);

  if (helper === null) return <p className="text-caption text-muted-foreground">{t("shared:actions.loading")}</p>;
  if (helper === "error") {
    return <EmptyState title={t("notFoundTitle")} body={t("notFoundBody")} action={<Button nativeButton={false} render={<Link to="../settings/helpers" />}>{t("backToHelpers")}</Button>} />;
  }
  const covering = helper.takeoverDate === today;
  const change = async (give: boolean) => {
    setBusy(true);
    try {
      await takeOverRoute(base.bid, helper, today, give);
      setHelper({ ...helper, takeoverDate: give ? null : today });
      if (give) {
        toast.success(t("routeBack", { name: helper.name ?? t("helper") }));
        navigate("../settings/helpers");
      }
    } catch {
      toast.error(t("saveFailed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <StaffRouteView
      bid={base.bid}
      uid={me?.uid ?? ""}
      mode="owner"
      actorName={me?.displayName ?? "Owner"}
      helperName={helper.name ?? t("helper")}
      bizName={base.name}
      areaIds={helper.areaIds}
      areas={base.areas}
      tz={base.tz}
      ownerUid={me?.uid ?? null}
      banner={
        <div role="note" className="flex flex-wrap items-center gap-3 bg-banner px-4 py-3 text-label font-semibold text-on-banner md:rounded-[12px]">
          <Button size="icon-sm" variant="outline" aria-label={t("common:back")} className="border-on-banner/40 bg-transparent text-on-banner" nativeButton={false} render={<Link to="../settings/helpers" />}><ArrowLeft /></Button>
          <UserCheck className="size-5 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">
            {covering ? t("coveringBanner", { name: helper.name ?? t("theHelper") }) : t("notCoveringBanner", { name: helper.name ?? t("theHelper") })}
          </span>
          {covering ? (
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => void change(true)}>{t("giveBack")}</Button>
          ) : (
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => void change(false)}>{t("takeOver")}</Button>
          )}
        </div>
      }
    />
  );
}
