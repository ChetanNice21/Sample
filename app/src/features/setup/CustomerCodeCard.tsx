import { Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { CodeCard } from "@/components/app/CodeCard";
import { Button } from "@/components/ui/button";
import type { SetupData } from "./data";
import { customerInviteText, ensureJoinCode, joinLink, whatsappUrl } from "./share";
import type { SetupPatch } from "./steps";

/** The business's customer join code with a WhatsApp share button. Creates the code the first time it shows. */
export function CustomerCodeCard({ data, patch, title }: { data: SetupData; patch: (p: SetupPatch) => void; title?: string }) {
  const { t } = useTranslation("setup");
  const code = data.business.joinCodes?.customer;
  const [failed, setFailed] = useState(false);
  const started = useRef(false);

  const create = () => {
    setFailed(false);
    ensureJoinCode(data, "customer")
      .then((c) => patch({ business: { joinCodes: { ...data.business.joinCodes, customer: c } } }))
      .catch(() => setFailed(true));
  };
  useEffect(() => {
    if (!code && !started.current) {
      started.current = true;
      create();
    }
  });

  if (!code) {
    return (
      <div className="flex flex-col gap-3 rounded-[14px] border border-border bg-surface p-4">
        <span className="text-row font-bold">{title ?? t("joinCode")}</span>
        {failed ? (
          <>
            <p className="text-caption text-danger">{t("codeFailed")}</p>
            <Button variant="outline" onClick={create}>{t("tryAgain")}</Button>
          </>
        ) : (
          <p className="text-caption text-muted-foreground">{t("makingCode")}</p>
        )}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <CodeCard code={code} label={title ?? t("joinCode")} />
      <Button variant="secondary" className="bg-primary-soft text-primary" onClick={() => window.open(whatsappUrl(customerInviteText(data.business.name, code, data.business.lang)), "_blank", "noopener")}>
        <Send aria-hidden /> {t("shareWhatsapp")}
      </Button>
      <p className="text-caption text-muted-foreground break-all">{t("orSendLink", { link: joinLink(code) })}</p>
    </div>
  );
}
