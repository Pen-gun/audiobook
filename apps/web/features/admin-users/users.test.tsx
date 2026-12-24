import type { AdminUser } from "@audiobook/shared";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { describe, expect, it, vi } from "vitest";
import { renderAdmin, userFixture } from "@/test/admin";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";
import { UsersView } from "./components/users-view";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }), usePathname: () => "/admin/users" }));

const row = (name: string) => within(screen.getByRole("link", { name }).closest("tr")!);

/** Answers the user list and records each request's query string. */
function mockUsers(items: AdminUser[] = [userFixture], nextCursor: string | null = null) {
  const queries: string[] = [];
  server.use(
    http.get(`${API}/admin/users`, ({ request }) => {
      queries.push(new URL(request.url).search);
      return ok({ items, nextCursor });
    }),
  );
  return queries;
}

describe("users list", () => {
  it("shows roles, status and join date", async () => {
    mockUsers([
      userFixture,
      { ...userFixture, id: "u2", name: "Super Admin", isSuperAdmin: true, roles: [] },
      { ...userFixture, id: "u3", name: "Banned User", roles: [], bannedAt: "2026-12-20T00:00:00.000Z", emailVerified: false },
      { ...userFixture, id: "u4", name: "Both", isSuperAdmin: true },
    ]);
    renderAdmin(<UsersView />);
    expect(await screen.findByRole("link", { name: "Ada Listener" })).toHaveAttribute("href", "/admin/users/u1");
    const ada = row("Ada Listener");
    expect(ada.getByText("listener@e2e.test")).toBeInTheDocument();
    expect(ada.getByText("Listener")).toBeInTheDocument();
    expect(ada.getByText("Active")).toBeInTheDocument();
    expect(ada.queryByText("Unverified")).not.toBeInTheDocument();
    expect(ada.getByText("12 Dec 2026")).toBeInTheDocument();
    expect(row("Super Admin").getByText("Super admin")).toBeInTheDocument();
    expect(row("Both").getByText("Super admin, Listener")).toBeInTheDocument();
    const banned = row("Banned User");
    expect(banned.getByText("None")).toBeInTheDocument();
    expect(banned.getByText("Banned")).toBeInTheDocument();
    expect(banned.getByText("Unverified")).toBeInTheDocument();
    expect(banned.queryByText("Active")).not.toBeInTheDocument();
  });

  it("initials fallback: a user without a name is known by their email", async () => {
    mockUsers([{ ...userFixture, name: "", email: "zed@x.io" }]);
    renderAdmin(<UsersView />);
    const link = await screen.findByRole("link", { name: "zed@x.io" });
    const cells = within(link.closest("tr")!);
    expect(cells.getByText("Z")).toBeInTheDocument();
    expect(cells.getAllByText("zed@x.io")).toHaveLength(1);
  });

  it("searches 300ms after typing stops, with special characters encoded", async () => {
    const queries = mockUsers();
    const { updates } = renderAdmin(<UsersView />);
    await screen.findByRole("link", { name: "Ada Listener" });
    expect(queries).toEqual(["?limit=24"]);
    const box = screen.getByRole("searchbox", { name: "Search users" });
    expect(box).toHaveAttribute("placeholder", "Search name or email");
    fireEvent.change(box, { target: { value: "5" } });
    fireEvent.change(box, { target: { value: " 5%_ " } });
    expect(updates).toHaveLength(0);
    await waitFor(() => expect(queries).toHaveLength(2));
    expect(queries[1]).toContain("q=5%25_");
    expect(updates.at(-1)?.searchParams.get("q")).toBe("5%_");
  });

  it("a link pressed right after typing is not undone by a late write of the search", async () => {
    mockUsers();
    const { updates } = renderAdmin(<UsersView />);
    const link = await screen.findByRole("link", { name: "Ada Listener" });
    link.addEventListener("click", (e) => e.preventDefault()); // jsdom cannot navigate
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "ada" } });
    fireEvent.click(link);
    await new Promise((r) => setTimeout(r, 350));
    expect(updates).toHaveLength(0);
  });

  it("searches at once on Enter", async () => {
    const queries = mockUsers();
    renderAdmin(<UsersView />);
    await userEvent.type(screen.getByRole("searchbox"), "ada{Enter}");
    await waitFor(() => expect(queries.at(-1)).toContain("q=ada"));
  });

  it("says when a search matches nobody, and clears it", async () => {
    mockUsers([]);
    const { updates } = renderAdmin(<UsersView />, { url: "?q=zzz" });
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent('No users match "zzz".'));
    expect(screen.getAllByText('No users match "zzz".')).toHaveLength(2); // once to read, once announced
    await userEvent.click(screen.getByRole("button", { name: "Clear search" }));
    await waitFor(() => expect(updates.at(-1)?.searchParams.has("q")).toBe(false));
    await waitFor(() => expect(screen.getByRole("searchbox")).toHaveValue(""));
  });

  it("offers a retry when the list fails", async () => {
    server.use(http.get(`${API}/admin/users`, () => fail(400, "Bad")));
    renderAdmin(<UsersView />);
    expect(await screen.findByText("We couldn't load users.")).toBeInTheDocument();
    mockUsers();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("link", { name: "Ada Listener" })).toBeInTheDocument();
  });

  it("loads the next page once, and shows a user on both pages once", async () => {
    let second = 0;
    server.use(
      http.get(`${API}/admin/users`, ({ request }) => {
        if (new URL(request.url).searchParams.get("cursor") !== "c1") return ok({ items: [userFixture], nextCursor: "c1" });
        second += 1;
        return ok({ items: [userFixture, { ...userFixture, id: "u2", name: "Bob" }], nextCursor: null });
      }),
    );
    renderAdmin(<UsersView />);
    const more = await screen.findByRole("button", { name: "Load more" });
    fireEvent.click(more);
    fireEvent.click(more);
    expect(await screen.findByRole("link", { name: "Bob" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Ada Listener" })).toHaveLength(1);
    expect(second).toBe(1);
    expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();
  });

  it("keeps the list when the next page fails", async () => {
    server.use(
      http.get(`${API}/admin/users`, ({ request }) =>
        new URL(request.url).searchParams.get("cursor") ? fail(400, "Bad") : ok({ items: [userFixture], nextCursor: "c1" }),
      ),
    );
    renderAdmin(<UsersView />);
    await userEvent.click(await screen.findByRole("button", { name: "Load more" }));
    expect(await screen.findByText("We couldn't load more.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ada Listener" })).toBeInTheDocument();
  });
});
