import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Custom utilities from globals.css. Without these, twMerge treats `text-small` as a colour
// (dropping `text-primary-foreground`) and keeps conflicting duration/shadow/ease classes.
const twMerge = extendTailwindMerge({
  extend: {
    theme: { radius: ["cover"] },
    classGroups: {
      "font-size": [
        { text: ["display", "h1", "h2", "h3", "body-lg", "body", "small", "label", "caption"] },
      ],
      duration: [{ duration: ["fast", "base", "slow"] }],
      shadow: [{ shadow: ["popover", "cover"] }],
      ease: [{ ease: ["standard", "out-slow"] }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
