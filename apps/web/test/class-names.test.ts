import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** A finished utility with the next one's variant glued to it: `empty:hiddenlg:col-span-4`, `h-11*:flex`. */
const JOINED =
  /(?:hidden|flex|grid|block|inline|truncate|full|auto|none|-\d+(?:\.5)?|\])(?:(?:sm|md|lg|xl|hover|focus|dark|disabled|first|last|empty|group|peer|motion|pointer|aria|data)(?:-[a-z-]+)?(?:-?\[[^\]\s]*\])?|\*):[a-z[*-]/;

describe("class names", () => {
  it("finds the typo it is made for, and not good classes", () => {
    for (const bad of ["empty:hiddenlg:col-span-4", "h-11*:data-[slot=x]:flex", "p-4md:p-6"]) expect(bad).toMatch(JOINED);
    for (const good of ["hidden lg:flex", "group-data-[state=on]/chip:block", "data-[size=default]:h-10", "[&_tr:last-child]:border-0"])
      expect(good).not.toMatch(JOINED);
  });

  it("no component has two classes joined together", () => {
    const joined = ["app", "components", "features"]
      .flatMap((dir) => (readdirSync(dir, { recursive: true }) as string[]).map((file) => join(dir, file)))
      .filter((file) => file.endsWith(".tsx") && !file.includes(".test."))
      .flatMap((file) =>
        readFileSync(file, "utf8")
          .split("\n")
          .flatMap((line, i) => (JOINED.test(line) ? [`${file}:${i + 1}`] : [])),
      );
    expect(joined).toEqual([]);
  });
});
