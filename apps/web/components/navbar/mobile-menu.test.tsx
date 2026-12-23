import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";
import { MobileMenu } from "./mobile-menu";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next-themes", () => ({ useTheme: () => ({ theme: "light", setTheme: vi.fn() }) }));
const signOut = vi.hoisted(() => vi.fn());
vi.mock("@/features/auth/hooks/use-sign-out", () => ({ useSignOut: () => ({ signOut, pending: false }) }));

const me = {
  user: { id: "u1", name: "Ann Lee", email: "ann@example.com", image: null, emailVerified: true, isSuperAdmin: false },
  roles: [],
};

function signedIn(permissions: string[] = []) {
  server.use(
    http.get(`${API}/me`, () => ok(me)),
    http.get(`${API}/me/permissions`, () => ok({ isSuperAdmin: false, permissions })),
  );
}

async function openSheet() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MobileMenu />
    </QueryClientProvider>,
  );
  await userEvent.click(screen.getByRole("button", { name: "Menu" }));
  return screen.findByRole("dialog");
}

beforeEach(() => {
  signOut.mockReset();
  server.use(http.get(`${API}/me`, () => fail(401, "Unauthorized")));
});

describe("MobileMenu", () => {
  it("signed out shows Home, Browse and Sign up free, and no Library", async () => {
    await openSheet();
    expect(await screen.findByRole("link", { name: "Sign up free" })).toHaveAttribute("href", "/sign-up?returnTo=%2F");
    expect(screen.getByRole("link", { name: "Home" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Browse" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Library" })).toBeNull();
    expect(screen.getByRole("radiogroup", { name: "Theme" })).toBeInTheDocument();
  });

  it("shows neither Sign up free, Sign out nor Library while me is pending", async () => {
    server.use(
      http.get(`${API}/me`, async () => {
        await new Promise((r) => setTimeout(r, 300));
        return ok(me);
      }),
    );
    await openSheet();
    expect(screen.queryByRole("link", { name: "Sign up free" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Sign out" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Library" })).toBeNull();
    expect(await screen.findByRole("link", { name: "Library" })).toBeInTheDocument();
  });

  it("signed in shows Library and Sign out, and no Sign up free or Admin", async () => {
    signedIn();
    await openSheet();
    expect(await screen.findByRole("link", { name: "Library" })).toHaveAttribute("href", "/library");
    expect(screen.queryByRole("link", { name: "Sign up free" })).toBeNull();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Admin" })).toBeNull();
  });

  it("shows Admin only with an admin permission", async () => {
    signedIn(["book:publish"]);
    await openSheet();
    expect(await screen.findByRole("link", { name: "Admin" })).toHaveAttribute("href", "/admin/books");
  });

  it("Sign out calls the shared sign-out and closes the sheet", async () => {
    signedIn();
    const dialog = await openSheet();
    await userEvent.click(await screen.findByRole("button", { name: "Sign out" }));
    expect(signOut).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
  });
});
