"use client";

import { Moon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatClock } from "@/lib/format";
import { SLEEP_OPTIONS } from "../constants";
import { useSleepRemaining } from "../hooks/use-sleep-timer";
import { usePlayer, type SleepOption } from "../store";

const labelOf = (o: SleepOption) => (o === "off" ? "Off" : o === "chapterEnd" ? "End of chapter" : `${o} minutes`);

export function SleepMenu() {
  const sleep = usePlayer((s) => s.sleep);
  const setSleep = usePlayer((s) => s.setSleep);
  const remainingMs = useSleepRemaining();

  // The store keeps only the end time, so show the smallest preset that covers what is left.
  const selected: SleepOption =
    sleep.kind === "off"
      ? "off"
      : sleep.kind === "chapterEnd"
        ? "chapterEnd"
        : (SLEEP_OPTIONS.find((o): o is 15 | 30 | 45 | 60 => typeof o === "number" && o * 60_000 >= (remainingMs ?? 0)) ?? 60);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="md" aria-label="Sleep timer" className="tabular-nums">
          <Moon aria-hidden />
          {sleep.kind === "timer" && remainingMs !== null ? formatClock(Math.ceil(remainingMs / 1000)) : null}
          {sleep.kind === "chapterEnd" ? "End of chapter" : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup value={String(selected)} onValueChange={(v) => setSleep(v === "off" || v === "chapterEnd" ? v : (Number(v) as SleepOption))}>
          {SLEEP_OPTIONS.map((o) => (
            <DropdownMenuRadioItem key={o} value={String(o)}>
              {labelOf(o)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
