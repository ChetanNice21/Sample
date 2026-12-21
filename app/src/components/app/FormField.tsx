import { CircleX } from "lucide-react";
import { useId, type ReactElement, cloneElement } from "react";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/** Label (15/600, 6 px gap) + control + error line in danger with a circle-x icon. */
export function FormField({
  label,
  error,
  hint,
  children,
  className,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: ReactElement<{ id?: string; "aria-invalid"?: boolean; "aria-describedby"?: string }>;
  className?: string;
}) {
  const id = useId();
  const msgId = `${id}-msg`;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {cloneElement(children, {
        id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": error || hint ? msgId : undefined,
      })}
      {error ? (
        <p id={msgId} className="flex items-center gap-1.5 text-caption text-danger">
          <CircleX className="size-4" aria-hidden />
          {error}
        </p>
      ) : hint ? (
        <p id={msgId} className="text-caption text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}
