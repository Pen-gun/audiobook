import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";
import { isActive } from "./is-active";
import { Navbar } from "./navbar";

const nav = vi.hoisted(() => ({ pathname: "/", search: "", push: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useRouter: () => ({ push: nav.push }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));
vi.mock("next-themes", () => ({ useTheme: () => ({ theme: "light", setTheme: vi.fn() }) }));

const me = {
  user: { id: "u1", name: "Ann Lee", email: "ann@example.com", image: null, emailVerified: true, isSuperAdmin: false },
  roles: [],
};

function renderNavbar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <Navbar />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  nav.pathname = "/";
  nav.search = "";
  nav.push.mockClear();
  server.use(http.get(`${API}/me`, () => fail(401, "Unauthorized")));
});

describe("isActive", () => {
  it("matches home exactly and the others by prefix", () => {
    expect(isActive("/", "/")).toBe(true);
    expect(isActive("/browse", "/")).toBe(false);
    expect(isActive("/library", "/library")).toBe(true);
    expect(isActive("/browse/anything", "/browse")).toBe(true);
    expect(isActive("/browser", "/browse")).toBe(false);
    expect(isActive("/books/x", "/browse")).toBe(false);
  });
});

describe("Navbar", () => {
  it("signed out shows sign in and sign up, and no Library", async () => {
    renderNavbar();
    expect(await screen.findByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in?returnTo=%2F");
    expect(screen.getByRole("link", { name: "Sign up" })).toHaveAttribute("href", "/sign-up?returnTo=%2F");
    expect(screen.queryByRole("link", { name: "Library" })).toBeNull();
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "Browse" })).toHaveAttribute("href", "/browse");
    expect(screen.getByRole("link", { name: "Earmark home" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("navigation", { name: "Main" })).toBeInTheDocument();
  });

  it("returnTo carries the path and search", async () => {
    nav.pathname = "/books/moby-dick";
    nav.search = "tab=reviews";
    renderNavbar();
    expect(await screen.findByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/sign-in?returnTo=%2Fbooks%2Fmoby-dick%3Ftab%3Dreviews",
    );
  });

  it("signed in shows Library once me is known", async () => {
    server.use(http.get(`${API}/me`, () => ok(me)));
    renderNavbar();
    expect(await screen.findByRole("link", { name: "Library" })).toHaveAttribute("href", "/library");
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
  });

  it("marks the active link on a nested route", async () => {
    nav.pathname = "/browse/anything";
    renderNavbar();
    expect(screen.getByRole("link", { name: "Browse" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Home" })).not.toHaveAttribute("aria-current");
    await screen.findByRole("link", { name: "Sign in" });
  });

  it("search submit goes to browse with the query", async () => {
    renderNavbar();
    const input = screen.getByRole("searchbox", { name: "Search" });
    expect(input).toHaveAttribute("placeholder", "Search by title, author or narrator");
    await userEvent.type(input, "moby dick{Enter}");
    expect(nav.push).toHaveBeenCalledWith("/browse?q=moby%20dick");
    await screen.findByRole("link", { name: "Sign in" });
  });

  it("blank search goes to browse", async () => {
    renderNavbar();
    await userEvent.type(screen.getByRole("searchbox", { name: "Search" }), "   {Enter}");
    expect(nav.push).toHaveBeenCalledWith("/browse");
    await screen.findByRole("link", { name: "Sign in" });
  });

  it("hides the search field on /browse", async () => {
    nav.pathname = "/browse";
    renderNavbar();
    expect(screen.queryByRole("searchbox")).toBeNull();
    await screen.findByRole("link", { name: "Sign in" });
  });

  it("phone search button opens browse with focus=search", async () => {
    renderNavbar();
    expect(screen.getByRole("link", { name: "Search" })).toHaveAttribute("href", "/browse?focus=search");
    await screen.findByRole("link", { name: "Sign in" });
  });
});
