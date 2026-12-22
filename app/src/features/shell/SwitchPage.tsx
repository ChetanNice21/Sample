import { Building2, House, LogOut, Plus, Truck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { BrandLockup } from "@/components/app/BrandLockup";
import { PublicPage } from "@/components/app/PublicPage";
import { Button } from "@/components/ui/button";
import { rememberRole, signOut } from "@/lib/auth-actions";
import { useAuth } from "@/lib/auth-context";
import type { Role } from "@doordelee/shared";

/** "Switch role / business": every business owned, every team worked for, every vendor linked. */
export default function SwitchPage() {
  const { t } = useTranslation("owner");
  const { user, memberships, links } = useAuth();
  const navigate = useNavigate();
  const go = async (role: Role, bid: string | null, path: string) => {
    if (user) await rememberRole(user.uid, role, bid);
    navigate(path);
  };
  const owned = memberships.filter((m) => m.role === "owner");
  const staff = memberships.filter((m) => m.role === "staff");
  const row = "justify-start bg-surface";
  return (
    <PublicPage
      actions={
        <Button variant="ghost" block onClick={() => signOut().then(() => navigate("/welcome", { replace: true }))}>
          <LogOut />
          {t("signOut")}
        </Button>
      }
    >
      <BrandLockup />
      <h1 className="font-display text-heading">{t("switchTitle")}</h1>
      <div className="flex flex-col gap-3">
        {owned.map((m) => (
          <Button key={m.businessId} variant="outline" size="lg" block className={row} onClick={() => go("owner", m.businessId, `/o/${m.businessId}/today`)}>
            <Building2 />
            {t("switchOwner", { name: m.businessName || t("myBusiness") })}
          </Button>
        ))}
        {staff.map((m) => (
          <Button key={m.businessId} variant="outline" size="lg" block className={row} onClick={() => go("staff", m.businessId, `/s/${m.businessId}/today`)}>
            <Truck />
            {t("switchStaff", { name: m.businessName || t("deliveryTeam") })}
          </Button>
        ))}
        {links.length > 0 && (
          <Button variant="outline" size="lg" block className={row} onClick={() => go("customer", null, "/c/home")}>
            <House />
            {t("switchCustomer", { count: links.length })}
          </Button>
        )}
        {owned.length === 0 && (
          <Button variant="outline" size="lg" block className={row} onClick={() => go("owner", null, "/o/setup")}>
            <Plus />
            {t("startBusiness")}
          </Button>
        )}
        <Button variant="outline" size="lg" block className={row} onClick={() => navigate("/join")}>
          <Plus />
          {t("joinVendor")}
        </Button>
      </div>
    </PublicPage>
  );
}
