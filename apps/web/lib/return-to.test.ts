import { describe, expect, it } from "vitest";
import { safeReturnTo } from "./return-to";

describe("safeReturnTo", () => {
  it.each(["//evil.com", "/\\evil", "https://evil.com", "", null, undefined, "books"])("rejects %j", (raw) => {
    expect(safeReturnTo(raw)).toBe("/");
  });
  it("passes local paths", () => {
    expect(safeReturnTo("/books/moby-dick?x=1")).toBe("/books/moby-dick?x=1");
  });
});
