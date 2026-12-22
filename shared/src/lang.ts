/**
 * Languages and the words of a bill. The bill text (WhatsApp message and PDF) is built in `shared` with no i18n
 * library, so it can be tested alone and used by any device. The vendor's chosen language picks the table.
 * Digits stay Latin (0-9) and money stays ₹ with Indian grouping in every language, so an amount is never misread.
 * AI-written Hindi and Marathi: see docs/TRANSLATION_REVIEW.md.
 */
export type Lang = "en" | "hi" | "mr";
export const LANGS: readonly Lang[] = ["en", "hi", "mr"];
export const LANG_NAMES: Record<Lang, string> = { en: "English", hi: "हिन्दी", mr: "मराठी" };

export const isLang = (v: unknown): v is Lang => v === "en" || v === "hi" || v === "mr";

export interface BillWords {
  monthsShort: string[];
  monthsLong: string[];
  earlierDues: string;
  extra: string;
  /** "29 days". */
  days: (n: number) => string;
  /** "2.5 packs in 5 days". */
  packsIn: (packs: string, days: number) => string;
  billFor: (business: string, month: string) => string;
  customer: string;
  thisMonth: string;
  noDeliveries: string;
  skipped: (n: number, list: string, mon: string) => string;
  monthTotal: (month: string) => string;
  otherCharges: string;
  otherChargesMonth: string;
  previousDues: string;
  duesTotal: string;
  partPaid: (billed: string, paid: string) => string;
  paymentsApplied: string;
  totalPayable: string;
  payNow: string;
  upiId: string;
  sentWith: (app: string) => string;
  notCharged: string;
  bill: string;
  issued: string;
  scanToPay: (amount: string) => string;
  paysDirectly: (business: string) => string;
  qrLabel: (amount: string) => string;
  billedPaid: (billed: string, paid: string) => string;
}

const en: BillWords = {
  monthsShort: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  monthsLong: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  earlierDues: "Earlier dues",
  extra: "Extra ",
  days: (n) => `${n} day${n === 1 ? "" : "s"}`,
  packsIn: (p, d) => `${p} packs in ${d} day${d === 1 ? "" : "s"}`,
  billFor: (b, m) => `${b} – Bill for ${m}`,
  customer: "Customer",
  thisMonth: "This month",
  noDeliveries: "No deliveries this month",
  skipped: (n, l, m) => `Skipped: ${n} day${n === 1 ? "" : "s"} (${l} ${m})`,
  monthTotal: (m) => `${m} total`,
  otherCharges: "Other charges",
  otherChargesMonth: "Other charges this month",
  previousDues: "Previous unpaid dues",
  duesTotal: "Dues total",
  partPaid: (b, p) => `(${b} − ${p} paid)`,
  paymentsApplied: "Payments applied",
  totalPayable: "Total payable",
  payNow: "Pay now",
  upiId: "UPI ID",
  sentWith: (a) => `Sent with ${a}`,
  notCharged: "Not charged",
  bill: "Bill",
  issued: "Issued",
  scanToPay: (a) => `Scan to pay ${a}`,
  paysDirectly: (b) => `Pays ${b} directly. Tell them once you have paid.`,
  qrLabel: (a) => `UPI QR for ${a}`,
  billedPaid: (b, p) => `${b} billed, ${p} paid`,
};

const hi: BillWords = {
  monthsShort: ["जन॰", "फ़र॰", "मार्च", "अप्रै॰", "मई", "जून", "जुला॰", "अग॰", "सित॰", "अक्टू॰", "नव॰", "दिस॰"],
  monthsLong: ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"],
  earlierDues: "पिछला बकाया",
  extra: "अतिरिक्त ",
  days: (n) => `${n} दिन`,
  packsIn: (p, d) => `${d} दिन में ${p} पैक`,
  billFor: (b, m) => `${b} – ${m} का बिल`,
  customer: "ग्राहक",
  thisMonth: "इस महीने",
  noDeliveries: "इस महीने कोई डिलीवरी नहीं",
  skipped: (n, l, m) => `छोड़े गए: ${n} दिन (${l} ${m})`,
  monthTotal: (m) => `${m} का कुल`,
  otherCharges: "अन्य शुल्क",
  otherChargesMonth: "इस महीने के अन्य शुल्क",
  previousDues: "पिछला बकाया",
  duesTotal: "कुल बकाया",
  partPaid: (b, p) => `(${b} − ${p} चुकाए)`,
  paymentsApplied: "समायोजित भुगतान",
  totalPayable: "कुल देय राशि",
  payNow: "अभी भुगतान करें",
  upiId: "UPI आईडी",
  sentWith: (a) => `${a} से भेजा गया`,
  notCharged: "शुल्क नहीं",
  bill: "बिल",
  issued: "जारी",
  scanToPay: (a) => `${a} चुकाने के लिए स्कैन करें`,
  paysDirectly: (b) => `सीधे ${b} को भुगतान होता है। भुगतान के बाद उन्हें बता दें।`,
  qrLabel: (a) => `${a} के लिए UPI QR`,
  billedPaid: (b, p) => `${b} बिल, ${p} चुकाए`,
};

const mr: BillWords = {
  monthsShort: ["जाने", "फेब्रु", "मार्च", "एप्रि", "मे", "जून", "जुलै", "ऑग", "सप्टें", "ऑक्टो", "नोव्हें", "डिसें"],
  monthsLong: ["जानेवारी", "फेब्रुवारी", "मार्च", "एप्रिल", "मे", "जून", "जुलै", "ऑगस्ट", "सप्टेंबर", "ऑक्टोबर", "नोव्हेंबर", "डिसेंबर"],
  earlierDues: "मागील थकबाकी",
  extra: "जादा ",
  days: (n) => `${n} दिवस`,
  packsIn: (p, d) => `${d} दिवसांत ${p} पॅक`,
  billFor: (b, m) => `${b} – ${m} चे बिल`,
  customer: "ग्राहक",
  thisMonth: "या महिन्याचे",
  noDeliveries: "या महिन्यात डिलिव्हरी नाही",
  skipped: (n, l, m) => `वगळलेले: ${n} दिवस (${l} ${m})`,
  monthTotal: (m) => `${m} एकूण`,
  otherCharges: "इतर शुल्क",
  otherChargesMonth: "या महिन्याचे इतर शुल्क",
  previousDues: "मागील थकबाकी",
  duesTotal: "एकूण थकबाकी",
  partPaid: (b, p) => `(${b} − ${p} भरले)`,
  paymentsApplied: "समायोजित रक्कम",
  totalPayable: "एकूण देय रक्कम",
  payNow: "आता पैसे भरा",
  upiId: "UPI आयडी",
  sentWith: (a) => `${a} मधून पाठवले`,
  notCharged: "शुल्क नाही",
  bill: "बिल",
  issued: "दिनांक",
  scanToPay: (a) => `${a} भरण्यासाठी स्कॅन करा`,
  paysDirectly: (b) => `थेट ${b} यांना पैसे जातात. भरल्यानंतर त्यांना कळवा.`,
  qrLabel: (a) => `${a} साठी UPI QR`,
  billedPaid: (b, p) => `${b} बिल, ${p} भरले`,
};

const WORDS: Record<Lang, BillWords> = { en, hi, mr };

/** The bill words for a language; anything unknown falls back to English. */
export const billWords = (lang?: string | null): BillWords => WORDS[isLang(lang) ? lang : "en"];
