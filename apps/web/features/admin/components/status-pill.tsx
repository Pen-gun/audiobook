import { Circle } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const TONES = {
  success: "bg-accent text-accent-foreground",
  accent: "bg-accent text-accent-foreground",
  neutral: "bg-muted text-muted-foreground",
  destructive: "bg-muted text-destructive",
} as const;

/** The admin status chip (design system §8.11) for statuses that are not a book's. The word is always shown. */
export function StatusPill({
  tone,
  icon = <Circle className="size-2 fill-current" aria-hidden />,
  children,
}: {
  tone: keyof typeof TONES;
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <span
      className={cn("text-label inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 whitespace-nowrap", TONES[tone])}
    >
      {icon}
      <span>{children}</span>
    </span>
  );
}
