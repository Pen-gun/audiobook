"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Uncontrolled: spread RHF's `register()` result (ref included) so autofill before hydration survives. */
export function PasswordInput({
  className,
  noun = "password",
  ...props
}: Omit<React.ComponentProps<"input">, "type"> & {
  /** Names the toggle ("Show {noun}"); pages with two password fields give each its own. */
  noun?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input {...props} type={visible ? "text" : "password"} className={cn("pr-12", className)} />
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-pressed={visible}
        aria-label={`${visible ? "Hide" : "Show"} ${noun}`}
        onClick={() => setVisible((v) => !v)}
        className="absolute top-1/2 right-1 -translate-y-1/2"
      >
        {visible ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
      </Button>
    </div>
  );
}
