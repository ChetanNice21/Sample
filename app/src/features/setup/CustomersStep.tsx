import { useEffect } from "react";
import { StepCard } from "./WizardLayout";
import { CustomerCodeCard } from "./CustomerCodeCard";
import type { StepProps } from "./steps";

/** Step 5. Customers join with the code or link; adding them by hand comes with the Customers screen. */
export default function CustomersStep({ data, patch, register }: StepProps) {
  useEffect(() => register(() => true));
  return (
    <div className="flex flex-col gap-4">
      <CustomerCodeCard data={data} patch={patch} title="Customer join code" />
      <p className="text-caption text-muted-foreground">Customers open the link or type the code, then you approve each one.</p>
      <StepCard title="Add customers yourself">
        <p className="text-body text-muted-foreground">
          After setup, open the Customers tab to add a customer with society, wing and flat number, or import a list. {data.customerCount ? `${data.customerCount} added so far.` : ""}
        </p>
      </StepCard>
    </div>
  );
}
