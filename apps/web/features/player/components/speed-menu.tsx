"use client";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { RATES } from "../constants";
import { usePlayer, type Rate } from "../store";

/** 0.75× · 1.0× · 1.25× · 1.5× · 1.75× · 2.0× */
export const formatRate = (r: number) => `${Number.isInteger(r) ? r.toFixed(1) : r}×`;

export function SpeedMenu() {
  const rate = usePlayer((s) => s.rate);
  const setRate = usePlayer((s) => s.setRate);
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="md" aria-label={`Playback speed, ${formatRate(rate)}`} className="w-16 px-0 tabular-nums">
          {formatRate(rate)}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup value={String(rate)} onValueChange={(v) => setRate(Number(v) as Rate)}>
          {RATES.map((r) => (
            <DropdownMenuRadioItem key={r} value={String(r)}>
              {formatRate(r)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
