import { describe, expect, it } from "vitest";
import { arrange, moveId } from "./move-id";

const ids = ["a", "b", "c", "d"];

describe("moveId", () => {
  it("moves down, up and to the ends", () => {
    expect(moveId(ids, "a", 1)).toEqual(["b", "a", "c", "d"]);
    expect(moveId(ids, "c", 1)).toEqual(["a", "c", "b", "d"]);
    expect(moveId(ids, "a", 3)).toEqual(["b", "c", "d", "a"]);
    expect(moveId(ids, "d", 0)).toEqual(["d", "a", "b", "c"]);
    expect(ids).toEqual(["a", "b", "c", "d"]);
  });
  it("returns the same list when nothing moves", () => {
    expect(moveId(ids, "b", 1)).toBe(ids);
    expect(moveId(ids, "zz", 1)).toBe(ids);
    expect(moveId(ids, "a", -1)).toBe(ids);
    expect(moveId(ids, "d", 4)).toBe(ids);
  });
});

describe("arrange", () => {
  it("names exactly the current ids: gone ones dropped, new ones last", () => {
    expect(arrange(["a", "b", "new"], ["c", "b", "a"])).toEqual(["b", "a", "new"]);
  });
});
