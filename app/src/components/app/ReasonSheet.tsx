import { useTranslation } from "react-i18next";
import { reasonLabel } from "./status";
import { NOT_DELIVERED_REASONS, type NotDeliveredReason } from "@doordelee/shared";
import { useState } from "react";
import { BottomSheet } from "@/components/app/BottomSheet";
import { Chip, ChipGroup } from "@/components/app/ChipGroup";
import { FormField } from "@/components/app/FormField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Not delivered: four reasons; "Other" needs a note. */
export function ReasonSheet({
  open,
  onOpenChange,
  title,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title?: string;
  onConfirm: (reason: NotDeliveredReason, note: string | null) => void;
}) {
  const { t } = useTranslation("shared");
  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title={title ?? t("status.notDelivered")} description={t("reason.hint")}>
      {open && <ReasonForm onConfirm={(r, n) => { onConfirm(r, n); onOpenChange(false); }} />}
    </BottomSheet>
  );
}

export function ReasonForm({ onConfirm, cta }: { onConfirm: (r: NotDeliveredReason, note: string | null) => void; cta?: string }) {
  const { t } = useTranslation("shared");
  const [reason, setReason] = useState<NotDeliveredReason>("Door locked");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  return (
    <div className="flex flex-col gap-4 px-4 pb-4">
      <ChipGroup label={t("reason.label")}>
        {NOT_DELIVERED_REASONS.map((r) => (
          <Chip key={r} selected={reason === r} onClick={() => { setReason(r); setError(""); }}>{reasonLabel(r)}</Chip>
        ))}
      </ChipGroup>
      {reason === "Other" && (
        <FormField label={t("reason.noteRequired")} error={error}>
          <Input value={note} onChange={(e) => { setNote(e.target.value); setError(""); }} placeholder={t("reason.whatHappened")} />
        </FormField>
      )}
      <Button
        size="lg"
        variant="destructive"
        onClick={() => {
          if (reason === "Other" && !note.trim()) return setError(t("reason.addNote"));
          onConfirm(reason, note.trim() || null);
        }}
      >
        {cta ?? t("reason.cta")}
      </Button>
    </div>
  );
}
