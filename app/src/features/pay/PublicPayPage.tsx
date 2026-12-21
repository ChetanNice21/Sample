import { isAndroid, readPayLink } from "@doordelee/shared";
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
  const [params] = useSearchParams();
  const link = readPayLink(params);
  const android = typeof navigator !== "undefined" && isAndroid(navigator.userAgent);
  if (!link) {
    return (
      <PublicPage>
        <BrandLockup size="sm" />
        <EmptyState title="This payment link does not work" body="Ask your vendor to send the bill again, or pay them with their UPI ID." />
      </PublicPage>
    );
  }
  return (
    <PublicPage>
      <BrandLockup size="sm" />
      <header>
        <h1 className="font-display text-heading">Pay {link.name}</h1>
        <p className="text-caption text-muted-foreground">{android ? "Pay in your UPI app, then tell them you have paid" : "Scan or copy, then tell them you have paid"}</p>
      </header>
      <UpiPayPanel
        name={link.name}
        upiId={link.upiId}
        amountPaise={link.amountPaise}
        note="Bill payment"
        android={android}
        desktop={false}
        paid={
          <div className="flex flex-col gap-2">
            {link.businessId ? (
              <Button size="lg" block nativeButton={false} render={<Link to={`/c/pay?v=${encodeURIComponent(link.businessId)}`} />}>I have paid: tell {link.name} in {brand.name}</Button>
            ) : null}
            <p className="text-center text-caption text-muted-foreground">
              Your dues change after {link.name} confirms your payment.{link.businessId ? ` Not using ${brand.name}? Send them the UTR on WhatsApp.` : " Send them the UTR on WhatsApp."}
            </p>
          </div>
        }
      />
    </PublicPage>
  );
}
