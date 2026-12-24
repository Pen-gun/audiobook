import { CircleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { Label } from "@/components/ui/label";

export type FormControlProps = {
  id: string;
  "aria-invalid": boolean;
  "aria-describedby": string | undefined;
};

/**
 * Label, control, and under it the helper or, when there is one, the error in its place, with the
 * id / aria-invalid / aria-describedby wiring (design system §8.2). Used by the auth and admin forms.
 * `aside` sits on the label row but last in the DOM, so Tab runs control, then aside.
 */
export function FormField({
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
  children: (control: FormControlProps) => ReactNode;
}) {
  const describedBy = error ? `${id}-error` : helper ? `${id}-helper` : undefined;
  return (
    <div className="grid grid-cols-[1fr_auto] gap-x-2 gap-y-2">
      <Label htmlFor={id} className="col-start-1 row-start-1">
        {label}
      </Label>
      <div className="col-span-2 row-start-2">
        {children({ id, "aria-invalid": !!error, "aria-describedby": describedBy })}
      </div>
      {error ? (
        <p id={describedBy} className="col-span-2 row-start-3 flex items-start gap-1 text-small text-destructive">
          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span className="min-w-0">{error}</span>
        </p>
      ) : helper ? (
        <p id={describedBy} className="col-span-2 row-start-3 text-caption text-muted-foreground">
          {helper}
        </p>
      ) : null}
      {aside ? <div className="col-start-2 row-start-1">{aside}</div> : null}
    </div>
  );
}
