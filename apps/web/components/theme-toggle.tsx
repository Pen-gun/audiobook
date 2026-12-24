"use client";

import { useSyncExternalStore } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const noopSubscribe = () => () => {};

function useMounted() {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

export function ThemeToggle() {
  const { theme = "light", setTheme } = useTheme();
  const mounted = useMounted();

  // The server and the first client render are identical and theme-neutral: both icons are in the markup and
  // CSS (the `dark` class next-themes sets before paint) shows one, so there is no mismatch and no placeholder.
  // Like any server-rendered button it does nothing until hydration: React ignores events fired before it has
  // attached its listeners, so a click in that short window is lost.
  const system = mounted && theme === "system";

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-md" aria-label="Theme">
          {system ? (
            <Monitor className="size-5" strokeWidth={1.75} aria-hidden />
          ) : (
            <>
              <Sun className="size-5 dark:hidden" strokeWidth={1.75} aria-hidden />
              <Moon className="hidden size-5 dark:block" strokeWidth={1.75} aria-hidden />
            </>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup value={mounted ? theme : "light"} onValueChange={setTheme}>
          <DropdownMenuRadioItem value="light">Light</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark">Dark</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="system">System</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
