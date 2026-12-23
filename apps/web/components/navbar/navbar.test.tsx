import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";
import { initials } from "./initials";
import { isActive } from "./is-active";
import { Navbar } from "./navbar";

const nav = vi.hoisted(() => ({ pathname: "/", search: "", push: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useRouter: () => ({ push: nav.push }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));
const auth = vi.hoisted(() => ({ signOut: vi.fn() }));
vi.mock("@/lib/auth-client", () => ({ authClient: { signOut: auth.signOut } }));
const toastError = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: { error: toastError } }));
vi.mock("next-themes", () => ({ useTheme: () => ({ theme: "light", setTheme: vi.fn() }) }));

const me = {
  user: { id: "u1", name: "Ann Lee", email: "ann@example.com", image: null, emailVerified: true, isSuperAdmin: false },
  roles: [],
};

let lastQc: QueryClient;
function renderNavbar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  lastQc = qc;
  return render(
    <QueryClientProvider client={qc}>
      <Navbar />
    </QueryClientProvider>,
  );
}

function signedInAs(opts: { permissions?: string[]; isSuperAdmin?: boolean; user?: Partial<Omit<typeof me.user, "image">> & { image?: string | null } } = {}) {
  server.use(
    http.get(`${API}/me`, () => ok({ ...me, user: { ...me.user, ...opts.user } })),
    http.get(`${API}/me/permissions`, () =>
      ok({ isSuperAdmin: opts.isSuperAdmin ?? false, permissions: opts.permissions ?? [] }),
    ),
  );
}

async function openMenu() {
  await userEvent.click(await screen.findByRole("button", { name: "Account menu" }));
}

beforeEach(() => {
  nav.pathname = "/";
  nav.search = "";
  nav.push.mockClear();
  auth.signOut.mockReset();
  toastError.mockClear();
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

describe("initials", () => {
  it("uses up to two letters of the name, else the email", () => {
    expect(initials("Paras Limbu", "p@x.com")).toBe("PL");
    expect(initials("", "zoe@x.com")).toBe("Z");
    expect(initials("Madonna", "m@x")).toBe("M");
    expect(initials("  ann   marie  lee ", "a@x")).toBe("AL");
  });
});

describe("Account menu", () => {
  it("shows the name and email, Your library and Sign out, and no Admin for a listener", async () => {
    signedInAs();
    renderNavbar();
    await openMenu();
    expect(screen.getByText("Ann Lee")).toBeInTheDocument();
    expect(screen.getByText("ann@example.com")).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Your library" })).toHaveAttribute("href", "/library");
    expect(screen.getByRole("menuitem", { name: "Sign out" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Admin" })).toBeNull();
  });

  it("shows Admin for a publisher", async () => {
    signedInAs({ permissions: ["book:publish"] });
    renderNavbar();
    await openMenu();
    expect(await screen.findByRole("menuitem", { name: "Admin" })).toHaveAttribute("href", "/admin/books");
  });

  it("shows Admin for a super admin without explicit permissions", async () => {
    signedInAs({ isSuperAdmin: true });
    renderNavbar();
    await openMenu();
    expect(await screen.findByRole("menuitem", { name: "Admin" })).toHaveAttribute("href", "/admin/books");
  });

  it("hides Admin while permissions are loading", async () => {
    server.use(
      http.get(`${API}/me`, () => ok(me)),
      http.get(`${API}/me/permissions`, async () => {
        await new Promise((r) => setTimeout(r, 300));
        return ok({ isSuperAdmin: false, permissions: ["book:publish"] });
      }),
    );
    renderNavbar();
    await openMenu();
    expect(screen.queryByRole("menuitem", { name: "Admin" })).toBeNull();
    expect(await screen.findByRole("menuitem", { name: "Admin" })).toBeInTheDocument();
  });

  it("falls back to initials when the image fails to load", async () => {
    signedInAs({ user: { image: "https://broken.invalid/a.png" } });
    renderNavbar();
    const button = await screen.findByRole("button", { name: "Account menu" });
    // jsdom never loads images, so Radix keeps the fallback and renders no <img>.
    expect(await within(button).findByText("AL")).toBeInTheDocument();
    expect(button.querySelector("img")).toBeNull();
  });

  it("truncates a very long name in the menu label", async () => {
    const long = "A".repeat(60);
    signedInAs({ user: { name: long } });
    renderNavbar();
    await openMenu();
    const label = screen.getByText(long);
    expect(label).toHaveClass("truncate");
    expect(label.className).toMatch(/max-w-/);
  });

  it("sign out clears the user, then refreshes, then goes home", async () => {
    signedInAs();
    const calls: string[] = [];
    auth.signOut.mockImplementation(async () => {
      calls.push("signOut");
      return { data: { success: true }, error: null };
    });
    nav.push.mockImplementation(() => calls.push("push"));
    renderNavbar();
    vi.spyOn(lastQc, "invalidateQueries").mockImplementation(async () => {
      calls.push("invalidate");
    });
    await openMenu();
    await userEvent.click(screen.getByRole("menuitem", { name: "Sign out" }));
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/"));
    expect(calls).toEqual(["signOut", "invalidate", "push"]);
    // No flash of the old avatar while the refetch is in flight.
    expect(await screen.findByRole("link", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Account menu" })).toBeNull();
    expect(toastError).not.toHaveBeenCalled();
  });

  it("keeps the user signed in and toasts when sign out fails", async () => {
    signedInAs();
    auth.signOut.mockRejectedValue(new Error("Network down"));
    renderNavbar();
    await openMenu();
    await userEvent.click(screen.getByRole("menuitem", { name: "Sign out" }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith("Network down"));
    expect(nav.push).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Account menu" })).toBeInTheDocument();
  });

  it("toasts when sign out returns an error result", async () => {
    signedInAs();
    auth.signOut.mockResolvedValue({ data: null, error: { message: "Session expired" } });
    renderNavbar();
    await openMenu();
    await userEvent.click(screen.getByRole("menuitem", { name: "Sign out" }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith("Session expired"));
    expect(nav.push).not.toHaveBeenCalled();
  });
});
