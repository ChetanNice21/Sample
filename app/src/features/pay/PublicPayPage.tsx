import { isAndroid, readPayLink } from "@doordelee/shared";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";
import { BrandLockup } from "@/components/app/BrandLockup";
import { EmptyState } from "@/components/app/EmptyState";
import { PublicPage } from "@/components/app/PublicPage";
import { UpiPayPanel } from "@/components/app/QRPayCard";
import { Button } from "@/components/ui/button";
import { brand } from "@/config/brand";

/**
 * The "Pay now" link in a WhatsApp bill (/pay?pa=&pn=&am=&v=). Everything it shows is in the link, so it needs no
 * sign-in and costs no Firestore read: customers without the app can pay too. "I have paid" needs the app (sign-in),
 * because a claim must come from the linked customer.
 */
export default function PublicPayPage() {
  const { t } = useTranslation("join");
  const [params] = useSearchParams();
  const link = readPayLink(params);
  const android = typeof navigator !== "undefined" && isAndroid(navigator.userAgent);
  if (!link) {
    return (
      <PublicPage>
        <BrandLockup size="sm" />
        <EmptyState title={t("payNotWork")} body={t("payNotWorkBody")} />
      </PublicPage>
    );
  }
  return (
    <PublicPage>
      <BrandLockup size="sm" />
      <header>
        <h1 className="font-display text-heading">{t("payTitle", { name: link.name })}</h1>
        <p className="text-caption text-muted-foreground">{t(android ? "paySubAndroid" : "paySubOther")}</p>
      </header>
      <UpiPayPanel
        name={link.name}
        upiId={link.upiId}
        amountPaise={link.amountPaise}
        note={t("payNote")}
        android={android}
        desktop={false}
        paid={
          <div className="flex flex-col gap-2">
            {link.businessId ? (
              <Button size="lg" block nativeButton={false} render={<Link to={`/c/pay?v=${encodeURIComponent(link.businessId)}`} />}>{t("iHavePaidTell", { name: link.name, app: brand.name })}</Button>
            ) : null}
            <p className="text-center text-caption text-muted-foreground">
              {link.businessId ? t("payFooterApp", { name: link.name, app: brand.name }) : t("payFooterPlain", { name: link.name })}
            </p>
          </div>
        }
      />
    </PublicPage>
  );
}
