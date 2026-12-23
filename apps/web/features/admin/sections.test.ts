import { describe, expect, it } from "vitest";
import { ADMIN_PERMISSIONS } from "../access-control/admin-permissions";
import { ADMIN_SECTIONS, allowedSections, firstAllowedSection } from "./sections";

describe("admin sections", () => {
  it("moderator sees books and users", () => {
    const p = { isSuperAdmin: false, permissions: ["book:publish", "review:delete:any", "user:read"] as const };
    expect(allowedSections({ ...p, permissions: [...p.permissions] }).map((s) => s.key)).toEqual(["books", "users"]);
  });
  it("super admin sees all", () => {
    expect(allowedSections({ isSuperAdmin: true, permissions: [] }).map((s) => s.key)).toEqual([
      "books",
      "imports",
      "genres",
      "users",
      "roles",
    ]);
  });
  it("author first section", () => {
    expect(firstAllowedSection({ isSuperAdmin: false, permissions: ["book:create"] })).toBe("/admin/books");
  });
  it("listener none", () => {
    expect(firstAllowedSection({ isSuperAdmin: false, permissions: [] })).toBeNull();
  });
  it("union of anyOf equals ADMIN_PERMISSIONS", () => {
    const union = new Set(ADMIN_SECTIONS.flatMap((s) => s.anyOf));
    // Literal on purpose: a typo in ADMIN_SECTIONS can't make both sides agree.
    const expected = [
      "book:create",
      "book:update:own",
      "book:update:any",
      "book:publish",
      "book:import",
      "genre:manage",
      "user:read",
      "role:manage",
    ];
    expect(union).toEqual(new Set(expected));
    expect(new Set(ADMIN_PERMISSIONS)).toEqual(new Set(expected));
  });
});
