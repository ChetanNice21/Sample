import type { ReactNode } from "react";
import { VendorSwitcher } from "@/components/app/VendorSwitcher";
import { useCustomer } from "./context";

/** Page title with a greeting, then the vendor switcher. Used by Home, Calendar and Bills. */
export function CustomerPage({ title, greeting = true, children }: { title: string; greeting?: boolean; children: ReactNode }) {
  const { name, vendors, vendor, setVendor } = useCustomer();
  return (
    <>
      <header>
        {greeting && <p className="text-label font-semibold text-muted-foreground">Hello, {name}</p>}
        <h1 className="font-display text-heading">{title}</h1>
      </header>
      <VendorSwitcher vendors={vendors} value={vendor.bid} onChange={setVendor} />
      {children}
    </>
  );
}
