import { billLineText, billWords, formatPaise, isUpiId, periodLabel, today, upiPayUrl, type Bill, type Lang } from "@doordelee/shared";
import { createPortal } from "react-dom";
import { UpiQr } from "@/components/app/QRPayCard";
import { brand } from "@/config/brand";

const row = "flex items-start justify-between gap-4 border-b border-border py-2.5";

/**
 * The bill as an A4 page (PDF board). Free "PDF": it is hidden on screen and shown only when printing, so the
 * browser's "Save as PDF" makes the file (no PDF library). Same stored numbers as the WhatsApp text: previous dues
 * month by month (oldest first), this month's lines, skipped days, total, and a UPI QR of the total.
 * It is a document for the customer, so every word comes from the VENDOR's language (`lang`), not the screen language.
 */
export function PrintBill({ businessName, upiId, customerName, address, bill, lang }: { businessName: string; upiId: string; customerName: string; address: string; bill: Bill; lang: Lang }) {
  const w = billWords(lang);
  const month = periodLabel(bill.month, true, lang);
  const mon = w.monthsShort[Number(bill.month.slice(5)) - 1]!;
  // India time, whatever the device clock's timezone.
  const day = today();
  const issued = `${Number(day.slice(8))} ${w.monthsShort[Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`;
  const qr = isUpiId(upiId) && bill.total > 0 ? upiPayUrl({ upiId, name: businessName, amountPaise: bill.total, note: `${w.bill} ${periodLabel(bill.month, false, lang)}` }) : null;
  return createPortal(
    <div id="print-root" lang={lang} className="mx-auto hidden w-full max-w-[794px] bg-qr-paper p-10 font-sans text-foreground">
      <header className="flex items-start justify-between gap-6">
        <div>
          <h1 className="font-display text-[32px] leading-tight">{businessName}</h1>
          <p className="text-caption text-muted-foreground">{brand.taglines[lang]}</p>
        </div>
        <div className="text-right">
          <p className="font-display text-heading">{w.bill} · {month}</p>
          <p className="text-caption text-muted-foreground">{w.issued} {issued}</p>
        </div>
      </header>
      <section className="mt-6 rounded-[14px] bg-surface2 px-4 py-3">
        <p className="text-row font-bold">{customerName}</p>
        {address && <p className="text-caption text-muted-foreground">{address}</p>}
      </section>
      {bill.previous.length > 0 && (
        <section className="mt-6 break-inside-avoid">
          <h2 className="font-display text-group">{w.previousDues}</h2>
          <ul>
            {bill.previous.map((r) => (
              <li key={r.period} className={row}>
                <span>
                  {periodLabel(r.period, true, lang)}
                  {r.paid > 0 && <span className="block text-meta text-muted-foreground">{w.billedPaid(formatPaise(r.billed), formatPaise(r.paid))}</span>}
                </span>
                <span>{formatPaise(r.due)}</span>
              </li>
            ))}
            <li className={`${row} font-bold`}><span>{w.duesTotal}</span><span>{formatPaise(bill.previousTotal)}</span></li>
          </ul>
        </section>
      )}
      <section className="mt-6 break-inside-avoid">
        <h2 className="font-display text-group">{month}</h2>
        <ul>
          {bill.lines.length === 0 && <li className={row}><span>{w.noDeliveries}</span><span>{formatPaise(0)}</span></li>}
          {bill.lines.map((l) => (
            <li key={`${l.extra}|${l.name}|${l.packLabel}|${l.rate}`} className={row}>
              <span>{billLineText(l, lang).split(" = ")[0]}</span>
              <span>{billLineText(l, lang).split(" = ")[1]}</span>
            </li>
          ))}
          {bill.skippedDays.length > 0 && <li className={row}><span>{w.skipped(bill.skippedDays.length, bill.skippedDays.join(", "), mon)}</span><span>{w.notCharged}</span></li>}
          {bill.otherCharges > 0 && <li className={row}><span>{w.otherCharges}</span><span>{formatPaise(bill.otherCharges)}</span></li>}
          <li className={`${row} font-bold`}><span>{w.monthTotal(w.monthsLong[Number(bill.month.slice(5)) - 1]!)}</span><span>{formatPaise(bill.charges)}</span></li>
        </ul>
      </section>
      {bill.creditApplied > 0 && <p className="mt-3 flex justify-between text-body"><span>{w.paymentsApplied}</span><span>−{formatPaise(bill.creditApplied)}</span></p>}
      <section className="mt-6 flex items-center justify-between rounded-[16px] bg-primary px-5 py-4 text-primary-foreground break-inside-avoid">
        <span className="text-row font-bold">{w.totalPayable}</span>
        <span className="font-display text-[32px] leading-none">{formatPaise(bill.total)}</span>
      </section>
      {qr && (
        <section className="mt-5 flex items-center gap-5 rounded-[16px] border border-border bg-surface p-4 break-inside-avoid">
          <UpiQr value={qr} label={w.qrLabel(formatPaise(bill.total))} className="size-36 shrink-0" />
          <div>
            <p className="font-display text-group">{w.scanToPay(formatPaise(bill.total))}</p>
            <p className="text-body text-muted-foreground">{w.upiId}: {upiId}</p>
            <p className="text-caption text-muted-foreground">{w.paysDirectly(businessName)}</p>
          </div>
        </section>
      )}
      <footer className="mt-6 flex items-center justify-between border-t border-border pt-3 text-caption text-muted-foreground">
        <span>{w.sentWith(brand.name)}</span>
        <span>{brand.taglines[lang]}</span>
      </footer>
    </div>,
    document.body,
  );
}
