import { billMessage, isUpiId, payLinkUrl, type Bill, type Customer } from "@doordelee/shared";
import { brand } from "@/config/brand";
import type { OwnerBase } from "@/features/owner/owner-context";

/** "Green Valley, Wing A, 302" for a customer; one place for the bill, the PDF and the bulk send list. */
const ADDRESS_WORDS = { en: { wing: "Wing", house: "House" }, hi: { wing: "विंग", house: "मकान" }, mr: { wing: "विंग", house: "घर" } } as const;

/** The address text goes into the bill, so its words follow the VENDOR's language (`base.lang`), English when missing. */
export function customerAddress(base: Pick<OwnerBase, "areas"> & { lang?: OwnerBase["lang"] }, c: Pick<Customer, "areaId" | "wingId" | "flat" | "houseNo">): string {
  const w = ADDRESS_WORDS[base.lang ?? "en"];
  const area = base.areas.find((a) => a.id === c.areaId);
  const wing = area?.wings.find((w) => w.id === c.wingId)?.name;
  return [area?.name, wing && `${w.wing} ${wing}`, c.flat ? c.flat : c.houseNo ? `${w.house} ${c.houseNo}` : ""].filter(Boolean).join(", ");
}

/** The "Pay now" link of a bill (no sign-in, no read), or undefined without a valid UPI ID or an amount. */
export function billPayUrl(base: Pick<OwnerBase, "upiId" | "name" | "bid">, bill: Pick<Bill, "total">): string | undefined {
  return isUpiId(base.upiId) && bill.total > 0 ? payLinkUrl(location.origin, { upiId: base.upiId, name: base.name, amountPaise: bill.total, businessId: base.bid }) : undefined;
}

/** The WhatsApp text of one vendor's bill, in the VENDOR's language (`base.lang`), with cumulative dues and the Pay now link. */
export function billText(base: Pick<OwnerBase, "areas" | "upiId" | "name" | "bid" | "lang">, c: Customer, bill: Bill): string {
  return billMessage({ lang: base.lang, businessName: base.name, appName: brand.name, customerName: c.name, address: customerAddress(base, c), bill, upiId: base.upiId || undefined, payUrl: billPayUrl(base, bill) });
}
