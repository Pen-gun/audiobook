"use client";

import { useSyncExternalStore } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

import {
  DropdownMenu,
  DropdownMenuCheckedItem,
  DropdownMenuContent,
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

const buttonClass =
  "inline-flex size-10 items-center justify-center rounded-md text-foreground transition-colors duration-(--duration-fast) ease-standard hover:bg-accent hover:text-accent-foreground pointer-coarse:size-11";

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const mounted = useMounted();

  if (!mounted) {
    return (
      <button type="button" aria-label="Theme" className={buttonClass}>
        <span className="size-5" aria-hidden />
      </button>
    );
  }

  const Icon = theme === "dark" ? Moon : theme === "system" ? Monitor : Sun;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label="Theme" className={buttonClass}>
          <Icon className="size-5" strokeWidth={1.75} aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuCheckedItem checked={theme === "light"} onSelect={() => setTheme("light")}>
          Light
        </DropdownMenuCheckedItem>
        <DropdownMenuCheckedItem checked={theme === "dark"} onSelect={() => setTheme("dark")}>
          Dark
        </DropdownMenuCheckedItem>
        <DropdownMenuCheckedItem checked={theme === "system"} onSelect={() => setTheme("system")}>
          System
        </DropdownMenuCheckedItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
