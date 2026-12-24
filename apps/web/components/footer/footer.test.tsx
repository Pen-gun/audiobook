import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import { http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";
import { Footer } from "./footer";

vi.mock("next/navigation", () => ({
  usePathname: () => "/books/moby-dick",
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams("tab=reviews"),
}));
const auth = vi.hoisted(() => ({ signOut: vi.fn() }));
vi.mock("@/lib/auth-client", () => ({ authClient: { signOut: auth.signOut } }));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

const me = {
  user: { id: "u1", name: "Ann Lee", email: "ann@example.com", image: null, emailVerified: true, isSuperAdmin: false },
  roles: [],
};

function renderFooter() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <Footer />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  auth.signOut.mockReset();
  server.use(http.get(`${API}/me`, () => fail(401, "Unauthorized")));
});
afterEach(() => vi.useRealTimers());

describe("Footer", () => {
  it("signed out links", async () => {
    renderFooter();
    expect(await screen.findByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/sign-in?returnTo=%2Fbooks%2Fmoby-dick%3Ftab%3Dreviews",
    );
    expect(screen.getByRole("link", { name: "Sign up" })).toHaveAttribute(
      "href",
      "/sign-up?returnTo=%2Fbooks%2Fmoby-dick%3Ftab%3Dreviews",
    );
    expect(screen.queryByRole("link", { name: "Library" })).toBeNull();
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "Browse" })).toHaveAttribute("href", "/browse");
    expect(screen.getByRole("navigation", { name: "Footer" })).toBeInTheDocument();
  });

  it("signed in links", async () => {
    server.use(http.get(`${API}/me`, () => ok(me)));
    renderFooter();
    expect(await screen.findByRole("link", { name: "Your library" })).toHaveAttribute("href", "/library");
    expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Library" })).toHaveAttribute("href", "/library");
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
  });

  it("uses current year", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-01-01T12:00:00Z"));
    renderFooter();
    expect(screen.getByText("© 2027 Earmark")).toBeInTheDocument();
  });

  it("no h1 in footer", () => {
    renderFooter();
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
    expect(screen.getByRole("heading", { level: 2, name: "Listen" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Account" })).toBeInTheDocument();
  });

  it("librivox link", () => {
    renderFooter();
    const link = screen.getByRole("link", { name: "LibriVox" });
    expect(link).toHaveAttribute("href", "https://librivox.org");
    expect(link.getAttribute("rel")).toContain("noopener");
    expect(screen.getByText(/public-domain readings from/)).toBeInTheDocument();
  });

  it("sign out once", async () => {
    server.use(http.get(`${API}/me`, () => ok(me)));
    auth.signOut.mockReturnValue(new Promise(() => {}));
    renderFooter();
    const button = await screen.findByRole("button", { name: "Sign out" });
    await act(async () => {
      button.click();
      button.click();
    });
    expect(auth.signOut).toHaveBeenCalledTimes(1);
  });
});
