import { PERMISSIONS } from "@audiobook/shared";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { API, fail } from "@/test/msw/envelope";
import { groupPermissions } from "./group-permissions";
import { catalogue, item, setup } from "./roles-test-setup";

const h = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: h.replace }), usePathname: () => "/admin/roles" }));

beforeEach(() => vi.clearAllMocks());
afterEach(() => toast.dismiss());

describe("groupPermissions", () => {
  it("puts every key in its group, in order, and keeps the ones it does not know", () => {
    const groups = groupPermissions([...catalogue, { key: "audit:read", description: "Read the audit log" }]);
    expect(groups.map((g) => [g.label, g.items.map((i) => i.key)])).toEqual([
      ["BOOKS", PERMISSIONS.filter((k) => k.startsWith("book:"))],
      ["GENRES", ["genre:manage"]],
      ["REVIEWS", ["review:delete:any"]],
      ["PEOPLE", ["user:read", "user:ban", "role:manage"]],
      ["OTHER", ["audit:read"]],
    ]);
  });

  it("omits empty groups", () => {
    expect(groupPermissions([{ key: "genre:manage", description: "x" }]).map((g) => g.label)).toEqual(["GENRES"]);
  });
});

describe("role list", () => {
  it("shows each role's counts, with singular forms", async () => {
    setup();
    expect(await item("Moderator")).toHaveTextContent("3 permissions · 2 people");
    expect(await item("Author")).toHaveTextContent("1 permission · 1 person");
    const system = await item("Listener");
    expect(system).toHaveTextContent("0 permissions · 12 people");
    expect(within(system).getByText("Built-in")).toBeInTheDocument();
    expect(within(await item("Moderator")).queryByText("Built-in")).not.toBeInTheDocument();
    expect(screen.getByText("Select a role to see what it can do.")).toBeInTheDocument();
  });

  it("opens the role in the URL", async () => {
    setup({ url: "?role=r2" });
    expect(await item("Moderator")).toHaveAttribute("aria-current", "true");
    expect(await screen.findByRole("region", { name: "Moderator" })).toBeInTheDocument();
  });

  it("puts the chosen role in the URL", async () => {
    const { updates } = setup();
    await userEvent.click(await item("Author"));
    expect(updates.at(-1)?.searchParams.get("role")).toBe("r3");
    expect(await screen.findByRole("region", { name: "Author" })).toBeInTheDocument();
  });

  it("a link to a deleted role selects nothing", async () => {
    setup({ url: "?role=gone" });
    await item("Moderator");
    expect(screen.getByText("Select a role to see what it can do.")).toBeInTheDocument();
    expect(document.querySelector("[aria-current]")).toBeNull();
  });

  it("offers a retry when the roles fail to load", async () => {
    setup({ handlers: [http.get(`${API}/admin/roles`, () => fail(400, "Bad"), { once: true })] });
    expect(await screen.findByText("We couldn't load roles.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await item("Moderator")).toBeInTheDocument();
  });
});
