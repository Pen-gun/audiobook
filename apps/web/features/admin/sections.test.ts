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
    expect(union).toEqual(new Set(ADMIN_PERMISSIONS));
  });
});
