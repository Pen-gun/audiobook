import { screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { adminMe, renderAdmin } from "@/test/admin";
import { AdminTopbar } from "./admin-topbar";

vi.mock("next/navigation", () => ({ useRouter: () => ({}), usePathname: () => "/admin/books" }));

it("is a banner landmark, so nothing on the phone page is outside one", () => {
  const permissions = { isSuperAdmin: true, permissions: [] };
  renderAdmin(<AdminTopbar user={adminMe!.user} initialPermissions={permissions} />);
  const banner = within(screen.getByRole("banner"));
  expect(banner.getByRole("button", { name: "Admin menu" })).toBeInTheDocument();
  expect(banner.getByText("Earmark Admin · Books")).toBeInTheDocument();
});
