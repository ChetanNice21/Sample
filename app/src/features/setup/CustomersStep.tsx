import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { StepCard } from "./WizardLayout";
import { CustomerCodeCard } from "./CustomerCodeCard";
import type { StepProps } from "./steps";

/** Step 5. Customers join with the code or link; adding them by hand comes with the Customers screen. */
export default function CustomersStep({ data, patch, register }: StepProps) {
  const { t } = useTranslation("setup");
  useEffect(() => register(() => true));
  return (
    <div className="flex flex-col gap-4">
      <CustomerCodeCard data={data} patch={patch} title={t("customerJoinCode")} />
      <p className="text-caption text-muted-foreground">{t("approveNote")}</p>
      <StepCard title={t("addYourself")}>
        <p className="text-body text-muted-foreground">
          {t("afterSetup")} {data.customerCount ? t("addedSoFar", { count: data.customerCount }) : ""}
        </p>
      </StepCard>
    </div>
  );
}
