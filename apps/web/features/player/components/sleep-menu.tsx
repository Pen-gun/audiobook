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

  const selected: SleepOption = sleep.kind === "timer" ? sleep.minutes : sleep.kind;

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
