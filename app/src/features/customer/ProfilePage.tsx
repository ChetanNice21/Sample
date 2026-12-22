import { ChevronRight, LogOut, Palette, Plus, Repeat } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { vendorStyle } from "@/components/app/vendor";
import { signOut } from "@/lib/auth-actions";
import { useAuth } from "@/lib/auth-context";
import { cn } from "@/lib/utils";
import { useCustomer } from "./context";
import { CustomerPage } from "./CustomerPage";

/** C6: who I am, my vendors (each separate), join another vendor, switch role, sign out. */
export default function ProfilePage() {
  const { t } = useTranslation("customer");
  const { t: tc } = useTranslation();
  const { name, vendors } = useCustomer();
  const { user, memberships } = useAuth();
  const navigate = useNavigate();
  return (
    <CustomerPage title={t("tabProfile")} greeting={false} switcher={false}>
      <section className="flex items-center gap-4 rounded-[14px] border border-border bg-surface p-4">
        <span className="grid size-14 shrink-0 place-items-center rounded-full bg-primary-soft font-display text-heading text-primary" aria-hidden>{name.trim().charAt(0).toUpperCase()}</span>
        <div className="min-w-0">
          <p className="text-row font-bold break-words">{name}</p>
          {user?.email && <p className="text-caption break-all text-muted-foreground">{user.email}</p>}
        </div>
      </section>
      <section aria-label={t("myVendors")} className="rounded-[14px] border border-border bg-surface px-4 py-3">
        <h2 className="border-b border-border pb-2 font-display text-group">{t("myVendors")}</h2>
        <ul className="divide-y divide-border">
          {vendors.map((v) => (
            <li key={v.bid} className="flex items-center gap-3 py-3">
              <span className={cn("size-2.5 shrink-0 rounded-full", vendorStyle(v.index).dot)} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-row font-semibold break-words">{v.name}</p>
                {v.profile?.phone && <a href={`tel:${v.profile.phone}`} className="text-caption font-semibold text-primary">{v.profile.phone}</a>}
              </div>
            </li>
          ))}
        </ul>
        <Button variant="outline" size="lg" block className="mt-1" onClick={() => navigate("/join")}>
          <Plus aria-hidden />
          {t("joinAnother")}
        </Button>
      </section>
      <ul className="flex flex-col divide-y divide-border rounded-[14px] border border-border bg-surface px-1">
        <li>
          <Link to="/appearance" className="flex items-center gap-3 px-3 py-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-primary-soft text-primary"><Palette className="size-5" aria-hidden /></span>
            <span className="min-w-0 flex-1 text-body font-semibold">{tc("appearanceTitle")}</span>
            <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        </li>
        <li>
          <Link to="/switch" className="flex items-center gap-3 px-3 py-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-primary-soft text-primary"><Repeat className="size-5" aria-hidden /></span>
            <span className="min-w-0 flex-1 text-body font-semibold">{memberships.length ? t("switchToBiz") : t("switchRole")}</span>
            <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        </li>
        <li>
          <button type="button" className="flex w-full items-center gap-3 px-3 py-3 text-left" onClick={() => void signOut().then(() => navigate("/welcome", { replace: true }))}>
            <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-danger-bg text-danger"><LogOut className="size-5" aria-hidden /></span>
            <span className="min-w-0 flex-1 text-body font-semibold text-danger">{t("signOut")}</span>
            <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          </button>
        </li>
      </ul>
    </CustomerPage>
  );
}
