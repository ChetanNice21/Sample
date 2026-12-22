import { billLineText as lineText, periodLabel as label, type BillLine } from "@doordelee/shared";
import { currentLang } from "./index";

/** "December 2026" in the screen language. For a bill sent to a customer, pass the vendor's language to the shared function instead. */
export const periodLabel = (p: string, long = true) => label(p, long, currentLang());
export const billLineText = (l: BillLine) => lineText(l, currentLang());
