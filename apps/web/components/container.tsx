import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** The page container (design system §4): 1280px at most, centred, gutters of 16 / 24 / 32px. */
export function Container({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="container" className={cn("mx-auto w-full max-w-7xl px-4 md:px-6 lg:px-8", className)} {...props} />;
}
