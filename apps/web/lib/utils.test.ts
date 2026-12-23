import { describe, expect, it } from "vitest";

import { cn } from "./utils";

describe("cn", () => {
  it("keeps a text colour next to a type-scale size", () => {
    expect(cn("text-primary-foreground", "text-small")).toBe("text-primary-foreground text-small");
  });

  it("still lets a later colour win", () => {
    expect(cn("text-foreground", "text-muted-foreground")).toBe("text-muted-foreground");
  });
});
