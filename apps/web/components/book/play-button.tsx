import { Loader2, Pause, Play } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type PlayButtonProps = {
  size: "sm" | "md" | "lg" | "xl";
  playing: boolean;
  /** Shows a spinner. The button stays pressable, so a pending or stalled play can be cancelled. */
  loading?: boolean;
  label: string;
  /** A function prop: render this from a client component, never pass `onClick` from a server one. */
  onClick: () => void;
};

// The one round button. 32 / 40 / 56 / 64px; at least 44px on touch.
const sizeClass = {
  sm: "size-8 pointer-coarse:size-11",
  md: "size-10 pointer-coarse:size-11",
  lg: "size-14 pointer-coarse:size-14",
  xl: "size-16 pointer-coarse:size-16",
} as const;
const iconClass = { sm: "size-4", md: "size-4", lg: "size-6", xl: "size-7" } as const;

export function PlayButton({ size, playing, loading = false, label, onClick }: PlayButtonProps) {
  const Icon = playing ? Pause : Play;
  return (
    <Button
      type="button"
      variant="primary"
      size="icon-md"
      aria-busy={loading || undefined}
      aria-label={playing ? "Pause" : label}
      onClick={onClick}
      className={cn("rounded-full", sizeClass[size])}
    >
      {/* Button hides the other icons while aria-busy. */}
      {loading ? <Loader2 aria-hidden data-slot="spinner" className="motion-safe:animate-spin" /> : null}
      <Icon className={iconClass[size]} fill="currentColor" aria-hidden />
    </Button>
  );
}
