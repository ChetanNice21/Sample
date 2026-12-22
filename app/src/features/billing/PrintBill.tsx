import { upiPayUrl, formatPaise, isUpiId, type Bill } from "@doordelee/shared";
import { periodLabel, billLineText } from "@/i18n/format";
import { createPortal } from "react-dom";
import { UpiQr } from "@/components/app/QRPayCard";
import { brand } from "@/config/brand";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const row = "flex items-start justify-between gap-4 border-b border-border py-2.5";

/**
 * The bill as an A4 page (PDF board). Free "PDF": it is hidden on screen and shown only when printing, so the
 * browser's "Save as PDF" makes the file (no PDF library). Same stored numbers as the WhatsApp text: previous dues
 * month by month (oldest first), this month's lines, skipped days, total, and a UPI QR of the total.
 */
export function PrintBill({ businessName, upiId, customerName, address, bill, issued }: { businessName: string; upiId: string; customerName: string; address: string; bill: Bill; issued: string }) {
  const month = periodLabel(bill.month);
  const mon = MONTHS[Number(bill.month.slice(5)) - 1];
  const qr = isUpiId(upiId) && bill.total > 0 ? upiPayUrl({ upiId, name: businessName, amountPaise: bill.total, note: `Bill ${periodLabel(bill.month, false)}` }) : null;
  return createPortal(
    <div id="print-root" className="mx-auto hidden w-full max-w-[794px] bg-qr-paper p-10 font-sans text-foreground">
      <header className="flex items-start justify-between gap-6">
        <div>
          <h1 className="font-display text-[32px] leading-tight">{businessName}</h1>
          <p className="text-caption text-muted-foreground">{brand.tagline}</p>
        </div>
        <div className="text-right">
          <p className="font-display text-heading">Bill · {month}</p>
          <p className="text-caption text-muted-foreground">Issued {issued}</p>
        </div>
      </header>
      <section className="mt-6 rounded-[14px] bg-surface2 px-4 py-3">
        <p className="text-row font-bold">{customerName}</p>
        {address && <p className="text-caption text-muted-foreground">{address}</p>}
      </section>
      {bill.previous.length > 0 && (
        <section className="mt-6 break-inside-avoid">
          <h2 className="font-display text-group">Previous unpaid dues</h2>
          <ul>
            {bill.previous.map((r) => (
              <li key={r.period} className={row}>
                <span>
                  {periodLabel(r.period)}
                  {r.paid > 0 && <span className="block text-meta text-muted-foreground">{formatPaise(r.billed)} billed, {formatPaise(r.paid)} paid</span>}
                </span>
                <span>{formatPaise(r.due)}</span>
              </li>
            ))}
            <li className={`${row} font-bold`}><span>Dues total</span><span>{formatPaise(bill.previousTotal)}</span></li>
          </ul>
        </section>
      )}
      <section className="mt-6 break-inside-avoid">
        <h2 className="font-display text-group">{month}</h2>
        <ul>
          {bill.lines.length === 0 && <li className={row}><span>No deliveries this month</span><span>{formatPaise(0)}</span></li>}
          {bill.lines.map((l) => (
            <li key={`${l.extra}|${l.name}|${l.packLabel}|${l.rate}`} className={row}>
              <span>{billLineText(l).split(" = ")[0]}</span>
              <span>{billLineText(l).split(" = ")[1]}</span>
            </li>
          ))}
          {bill.skippedDays.length > 0 && <li className={row}><span>Skipped {bill.skippedDays.length} day{bill.skippedDays.length === 1 ? "" : "s"} ({bill.skippedDays.join(", ")} {mon})</span><span>Not charged</span></li>}
          {bill.otherCharges > 0 && <li className={row}><span>Other charges</span><span>{formatPaise(bill.otherCharges)}</span></li>}
          <li className={`${row} font-bold`}><span>{periodLabel(bill.month).split(" ")[0]} total</span><span>{formatPaise(bill.charges)}</span></li>
        </ul>
      </section>
      {bill.creditApplied > 0 && <p className="mt-3 flex justify-between text-body"><span>Payments applied</span><span>−{formatPaise(bill.creditApplied)}</span></p>}
      <section className="mt-6 flex items-center justify-between rounded-[16px] bg-primary px-5 py-4 text-primary-foreground break-inside-avoid">
        <span className="text-row font-bold">Total payable</span>
        <span className="font-display text-[32px] leading-none">{formatPaise(bill.total)}</span>
      </section>
      {qr && (
        <section className="mt-5 flex items-center gap-5 rounded-[16px] border border-border bg-surface p-4 break-inside-avoid">
          <UpiQr value={qr} label={`UPI QR for ${formatPaise(bill.total)}`} className="size-36 shrink-0" />
          <div>
            <p className="font-display text-group">Scan to pay {formatPaise(bill.total)}</p>
            <p className="text-body text-muted-foreground">UPI ID: {upiId}</p>
            <p className="text-caption text-muted-foreground">Pays {businessName} directly. Tell them once you have paid.</p>
          </div>
        </section>
      )}
      <footer className="mt-6 flex items-center justify-between border-t border-border pt-3 text-caption text-muted-foreground">
        <span>Sent with {brand.name}</span>
        <span>{brand.tagline}</span>
      </footer>
    </div>,
    document.body,
  );
}
