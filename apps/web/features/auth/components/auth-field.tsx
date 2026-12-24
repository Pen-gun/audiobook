import type { ReactNode } from "react";
import { Label } from "@/components/ui/label";

export type AuthControlProps = {
  id: string;
  "aria-invalid": boolean;
  "aria-describedby": string | undefined;
};

/**
 * Label, control, optional helper and error, with the id / aria-invalid / aria-describedby wiring.
 * `aside` sits on the label row but last in the DOM, so Tab runs control, then aside.
 */
export function AuthField({
  id,
  label,
  helper,
  error,
  aside,
  children,
}: {
  id: string;
  label: string;
  helper?: ReactNode;
  error?: ReactNode;
  aside?: ReactNode;
  children: (control: AuthControlProps) => ReactNode;
}) {
  const helperId = helper ? `${id}-helper` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [helperId, errorId].filter(Boolean).join(" ") || undefined;
  return (
    <div className="grid grid-cols-[1fr_auto] gap-x-2 gap-y-2">
      <Label htmlFor={id} className="col-start-1 row-start-1">
        {label}
      </Label>
      <div className="col-span-2 row-start-2">
        {children({ id, "aria-invalid": !!error, "aria-describedby": describedBy })}
      </div>
      {helper ? (
        <p id={helperId} className="col-span-2 row-start-3 text-caption text-muted-foreground">
          {helper}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className={`col-span-2 ${helper ? "row-start-4" : "row-start-3"} text-small text-destructive`}>
          {error}
        </p>
      ) : null}
      {aside ? <div className="col-start-2 row-start-1">{aside}</div> : null}
    </div>
  );
}
