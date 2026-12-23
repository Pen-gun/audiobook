import { describe, expect, it } from "vitest";
import { safeReturnTo } from "./return-to";

describe("safeReturnTo", () => {
  it.each(["//evil.com", "/\\evil", "https://evil.com", "", null, undefined, "books"])("rejects %j", (raw) => {
    expect(safeReturnTo(raw)).toBe("/");
  });
  it.each([
    "/\t/evil.com",
    "/\n/evil.com",
    "/\r/evil.com",
    decodeURIComponent("%2F%09%2Fevil.com"),
    "/a\u0000b",
    "/a\u007Fb",
  ])("rejects control characters %j", (raw) => {
    expect(safeReturnTo(raw)).toBe("/");
  });
  it.each(["/.//evil.com", "/..//evil.com", "/%2e//evil.com", "/a/..//evil.com", "/./\\evil.com"])(
    "rejects dot-segment bypass %j",
    (raw) => {
      expect(safeReturnTo(raw)).toBe("/");
    },
  );
  it("passes local paths", () => {
    expect(safeReturnTo("/books/moby-dick?x=1")).toBe("/books/moby-dick?x=1");
    expect(safeReturnTo("/browse?genre=poetry#top")).toBe("/browse?genre=poetry#top");
  });
});
