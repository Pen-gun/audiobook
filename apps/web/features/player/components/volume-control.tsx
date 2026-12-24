"use client";

import { Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import { usePlayer } from "../store";

/** Mute toggle and a 96px slider. */
export function VolumeControl({ className }: { className?: string }) {
  const volume = usePlayer((s) => s.volume);
  const muted = usePlayer((s) => s.muted);
  const setVolume = usePlayer((s) => s.setVolume);
  const toggleMute = usePlayer((s) => s.toggleMute);
  const Icon = muted || volume === 0 ? VolumeX : Volume2;

  return (
    <div className={cn("flex items-center gap-1", className)}>
      <Button type="button" variant="ghost" size="icon-md" aria-label={muted ? "Unmute" : "Mute"} onClick={toggleMute}>
        <Icon aria-hidden />
      </Button>
      <Slider
        className="h-6 w-24 pointer-coarse:h-11"
        value={[muted ? 0 : volume * 100]}
        min={0}
        max={100}
        step={1}
        onValueChange={([v = 0]) => {
          if (muted && v > 0) toggleMute();
          setVolume(v / 100);
        }}
        thumbProps={{ "aria-label": "Volume" }}
      />
    </div>
  );
}
