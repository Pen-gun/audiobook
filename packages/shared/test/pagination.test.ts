import { decodeCursor, encodeCursor, paginationQuery } from "../src/index.js";

it("cursor round-trips", () => {
  expect(decodeCursor(encodeCursor(48))).toBe(48);
});
it("invalid or absent cursor decodes to 0", () => {
  expect(decodeCursor("garbage")).toBe(0);
  expect(decodeCursor(undefined)).toBe(0);
});
it("limit is validated and defaults to 24", () => {
  expect(() => paginationQuery.parse({ limit: "100" })).toThrow();
  expect(paginationQuery.parse({}).limit).toBe(24);
});
