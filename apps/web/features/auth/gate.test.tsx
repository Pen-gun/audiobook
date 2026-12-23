import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, screen } from "@testing-library/react";
import { delay, http } from "msw";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";
import { SignUpGate } from "./components/sign-up-gate";
import { useGate, useRequireListener } from "./hooks/use-gate";

const loc = vi.hoisted(() => ({ pathname: "/books/x", search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => loc.pathname,
  useSearchParams: () => new URLSearchParams(loc.search),
}));
vi.mock("@/lib/use-media-query", () => ({ useMediaQuery: () => true }));

const user = (emailVerified: boolean) => ({
  user: {
    id: "u1",
    name: "Ann",
    email: "ann@example.com",
    image: null,
    emailVerified,
    isSuperAdmin: false,
  },
});

function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      {children}
      <SignUpGate />
    </QueryClientProvider>
  );
  return renderHook(() => useRequireListener(), { wrapper });
}

beforeEach(() => {
  loc.pathname = "/books/x";
  loc.search = "";
  useGate.setState({ state: { open: false } });
});

describe("useRequireListener", () => {
  it("opens signup for signed-out play", async () => {
    server.use(http.get(`${API}/me`, () => fail(401, "Unauthorized")));
    const { result } = setup();
    let allowed = true;
    await act(async () => {
      allowed = await result.current("play");
    });
    expect(allowed).toBe(false);
    expect(await screen.findByRole("heading", { name: "Sign up to start listening" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign up free" })).toHaveAttribute(
      "href",
      "/sign-up?returnTo=%2Fbooks%2Fx",
    );
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/sign-in?returnTo=%2Fbooks%2Fx",
    );
  });

  it("returnTo keeps search", async () => {
    loc.pathname = "/browse";
    loc.search = "genre=poetry&sort=newest";
    server.use(http.get(`${API}/me`, () => fail(401, "Unauthorized")));
    const { result } = setup();
    await act(async () => {
      await result.current("play");
    });
    expect(await screen.findByRole("link", { name: "Sign up free" })).toHaveAttribute(
      "href",
      expect.stringContaining("returnTo=%2Fbrowse%3Fgenre%3Dpoetry%26sort%3Dnewest"),
    );
  });

  it("opens verify for unverified play", async () => {
    server.use(http.get(`${API}/me`, () => ok(user(false))));
    const { result } = setup();
    let allowed = true;
    await act(async () => {
      allowed = await result.current("play");
    });
    expect(allowed).toBe(false);
    expect(await screen.findByRole("heading", { name: "Verify your email to listen" })).toBeInTheDocument();
    expect(screen.getByText(/ann@example\.com/)).toBeInTheDocument();
  });

  it("allows unverified save", async () => {
    server.use(http.get(`${API}/me`, () => ok(user(false))));
    const { result } = setup();
    let allowed = false;
    await act(async () => {
      allowed = await result.current("save");
    });
    expect(allowed).toBe(true);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("waits for me before deciding", async () => {
    server.use(
      http.get(`${API}/me`, async () => {
        await delay(200);
        return ok(user(true));
      }),
    );
    const { result } = setup();
    const start = Date.now();
    let allowed = false;
    await act(async () => {
      allowed = await result.current("play");
    });
    expect(Date.now() - start).toBeGreaterThanOrEqual(150);
    expect(allowed).toBe(true);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it.each([
    ["save", "Sign up to keep a library"],
    ["bookmark", "Sign up to save bookmarks"],
    ["review", "Sign up to rate this book"],
  ] as const)("title for %s", async (reason, title) => {
    server.use(http.get(`${API}/me`, () => fail(401, "Unauthorized")));
    const { result } = setup();
    await act(async () => {
      await result.current(reason);
    });
    expect(await screen.findByRole("heading", { name: title })).toBeInTheDocument();
    expect(
      screen.getByText(
        "Earmark is free. Create an account to play books, pick up where you left off and keep a library.",
      ),
    ).toBeInTheDocument();
  });
});
