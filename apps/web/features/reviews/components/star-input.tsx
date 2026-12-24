"use client";

import { Star } from "lucide-react";
import { RadioGroup as RadioGroupPrimitive } from "radix-ui";
import type { Ref } from "react";
import { RadioGroup } from "@/components/ui/radio-group";
import { cn } from "@/lib/utils";

/** Five radios, 32px targets; the arrow keys move and choose (Radix RadioGroup). `value` 0 means none yet. */
export function StarInput({
  value,
  onChange,
  describedBy,
  invalid,
  disabled,
  groupRef,
}: {
  value: number;
  onChange: (rating: number) => void;
  describedBy?: string;
  invalid?: boolean;
  disabled?: boolean;
  groupRef?: Ref<HTMLDivElement>;
}) {
  return (
    <RadioGroup
      ref={groupRef}
      aria-label="Your rating"
      aria-describedby={describedBy}
      aria-invalid={invalid || undefined}
      orientation="horizontal"
      disabled={disabled}
      value={value > 0 ? String(value) : ""}
      onValueChange={(next) => onChange(Number(next))}
      className="flex gap-0.5"
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <RadioGroupPrimitive.Item
          key={n}
          value={String(n)}
          aria-label={n === 1 ? "1 star" : `${n} stars`}
          className="grid size-8 place-items-center rounded-sm text-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:size-11"
        >
          <Star aria-hidden className={cn("size-6", n <= value ? "fill-current" : "text-muted-foreground")} />
        </RadioGroupPrimitive.Item>
      ))}
    </RadioGroup>
  );
}
