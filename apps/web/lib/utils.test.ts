import { describe, expect, it } from "vitest";

import { cn } from "./utils";

describe("cn", () => {
  it("keeps a text colour next to a type-scale size", () => {
    expect(cn("text-primary-foreground", "text-small")).toBe("text-primary-foreground text-small");
  });

  it("still lets a later colour win", () => {
    expect(cn("text-foreground", "text-muted-foreground")).toBe("text-muted-foreground");
  });

  it("merges custom duration, shadow and ease utilities", () => {
    expect(cn("duration-200", "duration-fast")).toBe("duration-fast");
    expect(cn("shadow-sm", "shadow-popover")).toBe("shadow-popover");
    expect(cn("ease-in", "ease-standard")).toBe("ease-standard");
  });

  it("merges the cover radius and shadow", () => {
    expect(cn("rounded-sm", "rounded-cover")).toBe("rounded-cover");
    expect(cn("rounded-cover", "rounded-lg")).toBe("rounded-lg");
    expect(cn("shadow-popover", "shadow-cover")).toBe("shadow-cover");
  });
});
