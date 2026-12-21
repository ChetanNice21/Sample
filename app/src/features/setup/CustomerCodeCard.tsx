import { Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CodeCard } from "@/components/app/CodeCard";
import { Button } from "@/components/ui/button";
import type { SetupData } from "./data";
import { customerInviteText, ensureJoinCode, joinLink, whatsappUrl } from "./share";
import type { SetupPatch } from "./steps";

/** The business's customer join code with a WhatsApp share button. Creates the code the first time it shows. */
export function CustomerCodeCard({ data, patch, title }: { data: SetupData; patch: (p: SetupPatch) => void; title?: string }) {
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
        <span className="text-row font-bold">{title ?? "Join code"}</span>
        {failed ? (
          <>
            <p className="text-caption text-danger">Could not make a code. Creating one needs an internet connection.</p>
            <Button variant="outline" onClick={create}>Try again</Button>
          </>
        ) : (
          <p className="text-caption text-muted-foreground">Making your code…</p>
        )}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <CodeCard code={code} label={title ?? "Join code"} />
      <Button variant="secondary" className="bg-success-bg text-primary" onClick={() => window.open(whatsappUrl(customerInviteText(data.business.name, code)), "_blank", "noopener")}>
        <Send aria-hidden /> Share on WhatsApp
      </Button>
      <p className="text-caption text-muted-foreground break-all">Or send this link: {joinLink(code)}</p>
    </div>
  );
}
