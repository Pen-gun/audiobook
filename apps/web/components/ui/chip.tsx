"use client";

import * as React from "react";
import { Check } from "lucide-react";
import { Toggle as TogglePrimitive } from "radix-ui";

import { Toggle } from "@/components/ui/toggle";
import { cn } from "@/lib/utils";

// Design system §8.7: 32px, full radius, 12px x-padding. Pressed shows a leading Check
// so state is never carried by colour alone. Pressed state is exposed as `aria-pressed`.
function Chip({
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof TogglePrimitive.Root>, "variant" | "size">) {
  return (
    <Toggle
      data-slot="chip"
      className={cn(
        "group/chip h-8 gap-1.5 rounded-full border border-border px-3 text-foreground data-[state=on]:border-transparent pointer-coarse:min-h-11",
        className,
      )}
      {...props}
    >
      <Check aria-hidden className="hidden group-data-[state=on]/chip:block" />
      {children}
    </Toggle>
  );
}

export { Chip };
