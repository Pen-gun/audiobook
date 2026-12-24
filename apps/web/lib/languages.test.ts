import { describe, expect, it } from "vitest";
import { languageName } from "./languages";

describe("languageName", () => {
  it("names a known code", () => {
    expect(languageName("en")).toBe("English");
    expect(languageName("de")).toBe("German");
  });

  it("upper-cases an unknown code", () => {
    expect(languageName("xx")).toBe("XX");
  });
});
