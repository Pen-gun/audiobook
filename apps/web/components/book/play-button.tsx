import { Loader2, Pause, Play } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type PlayButtonProps = {
  size: "sm" | "md" | "lg";
  playing: boolean;
  /** Shows a spinner. The button stays pressable, so a pending or stalled play can be cancelled. */
  loading?: boolean;
  label: string;
  /** A function prop: render this from a client component, never pass `onClick` from a server one. */
  onClick: () => void;
};

// Design system §8.1: the one round button. 32 / 40 / 56px; at least 44px on touch.
const sizeClass = {
  sm: "size-8 pointer-coarse:size-11",
  md: "size-10 pointer-coarse:size-11",
  lg: "size-14 pointer-coarse:size-14",
} as const;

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
      <Icon className={size === "lg" ? "size-6" : "size-4"} fill="currentColor" aria-hidden />
    </Button>
  );
}
