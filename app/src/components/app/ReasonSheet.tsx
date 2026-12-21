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
  title = "Not delivered",
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title?: string;
  onConfirm: (reason: NotDeliveredReason, note: string | null) => void;
}) {
  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title={title} description="Choose a reason. It will not be billed.">
      {open && <ReasonForm onConfirm={(r, n) => { onConfirm(r, n); onOpenChange(false); }} />}
    </BottomSheet>
  );
}

export function ReasonForm({ onConfirm, cta = "Mark not delivered" }: { onConfirm: (r: NotDeliveredReason, note: string | null) => void; cta?: string }) {
  const [reason, setReason] = useState<NotDeliveredReason>("Door locked");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  return (
    <div className="flex flex-col gap-4 px-4 pb-4">
      <ChipGroup label="Reason">
        {NOT_DELIVERED_REASONS.map((r) => (
          <Chip key={r} selected={reason === r} onClick={() => { setReason(r); setError(""); }}>{r}</Chip>
        ))}
      </ChipGroup>
      {reason === "Other" && (
        <FormField label="Note (required)" error={error}>
          <Input value={note} onChange={(e) => { setNote(e.target.value); setError(""); }} placeholder="What happened?" />
        </FormField>
      )}
      <Button
        size="lg"
        variant="destructive"
        onClick={() => {
          if (reason === "Other" && !note.trim()) return setError("Add a short note");
          onConfirm(reason, note.trim() || null);
        }}
      >
        {cta}
      </Button>
    </div>
  );
}
