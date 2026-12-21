import { Receipt } from "lucide-react";
import { EmptyState } from "@/components/app/EmptyState";
import { CustomerPage } from "./CustomerPage";
import { useCustomer } from "./context";

/** Bills (BC_m) are built with the billing steps. Until then the tab says so, per vendor. */
export default function BillsPage() {
  const { vendor } = useCustomer();
  return (
    <CustomerPage title="Bills" greeting={false}>
      <EmptyState icon={Receipt} title="Bills are coming" body={`Your monthly bill from ${vendor.name} will appear here once billing is switched on. Each vendor has its own bill.`} />
    </CustomerPage>
  );
}
