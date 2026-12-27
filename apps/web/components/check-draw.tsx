import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

/** A tick that draws itself once, when it appears. For rare good news only; the text beside it says what happened. */
export function CheckDraw({ className }: { className?: string }) {
  return <Check aria-hidden className={cn("[&>path]:animate-check-draw", className)} />;
}
