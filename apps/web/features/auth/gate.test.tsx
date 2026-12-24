import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, renderHook, screen, waitFor, within } from "@testing-library/react";
import { toast } from "sonner";
import { delay, http } from "msw";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyIdentity } from "@/features/access-control/api/apply-identity";
import { API, fail, ok } from "@/test/msw/envelope";
import { qk } from "@/lib/query-keys";
import { server } from "@/test/msw/server";
import { SignUpGate } from "./components/sign-up-gate";
import { useGate, useRequireListener } from "./hooks/use-gate";

const media = vi.hoisted(() => ({ desktop: true }));
vi.mock("@/lib/use-media-query", () => ({ useMediaQuery: () => media.desktop }));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));
const nav = vi.hoisted(() => ({ pathname: "/books/x" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname }));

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

let lastQc: QueryClient;
function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } });
  lastQc = qc;
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      {children}
      <SignUpGate />
    </QueryClientProvider>
  );
  return renderHook(() => useRequireListener(), { wrapper });
}

beforeEach(() => {
  media.desktop = true;
  nav.pathname = "/books/x";
  window.history.pushState({}, "", "/books/x");
  vi.mocked(toast.error).mockClear();
  useGate.setState({ state: { open: false } });
});

describe("SignUpGate navigation and focus", () => {
  const openSignup = () => act(() => useGate.getState().openSignup("play", "/books/x"));

  it("closes the gate when a link is clicked", async () => {
    setup();
    openSignup();
    const link = await screen.findByRole("link", { name: "Sign up free" });
    link.addEventListener("click", (e) => e.preventDefault());
    fireEvent.click(link);
    expect(useGate.getState().state.open).toBe(false);

    openSignup();
    const signIn = await screen.findByRole("link", { name: "Sign in" });
    signIn.addEventListener("click", (e) => e.preventDefault());
    fireEvent.click(signIn);
    expect(useGate.getState().state.open).toBe(false);
  });

  it("closes the gate when the pathname changes", async () => {
    const { rerender } = setup();
    openSignup();
    await screen.findByRole("dialog");
    expect(useGate.getState().state.open).toBe(true);
    nav.pathname = "/sign-up";
    rerender();
    await waitFor(() => expect(useGate.getState().state.open).toBe(false));
  });

  it("returns focus to the opener on close", async () => {
    setup();
    const opener = document.createElement("button");
    document.body.append(opener);
    opener.focus();
    openSignup();
    const title = await screen.findByRole("heading", { name: "Sign up to start listening" });
    await waitFor(() => expect(title).toHaveFocus());
    act(() => useGate.getState().close());
    await waitFor(() => expect(opener).toHaveFocus());
    opener.remove();
  });

  it("close clears the stored opener", () => {
    const opener = document.createElement("button");
    act(() => useGate.getState().openSignup("play", "/books/x", opener));
    expect(useGate.getState().opener).toBe(opener);
    act(() => useGate.getState().close());
    expect(useGate.getState().opener).toBeNull();
  });

  it("does not pull focus back to the opener when the pathname change closed the gate", async () => {
    const { rerender } = setup();
    const opener = document.createElement("button");
    document.body.append(opener);
    opener.focus();
    openSignup();
    const title = await screen.findByRole("heading", { name: "Sign up to start listening" });
    await waitFor(() => expect(title).toHaveFocus());
    const main = document.createElement("main");
    main.tabIndex = -1;
    document.body.append(main);
    // The real app moves focus to #main on a route change; do the same here and never re-focus it afterwards.
    nav.pathname = "/sign-up";
    act(() => main.focus());
    rerender();
    await waitFor(() => expect(useGate.getState().state.open).toBe(false));
    await new Promise((r) => setTimeout(r, 100));
    expect(opener).not.toHaveFocus();
    opener.remove();
    main.remove();
  });

  it("moves focus to the dialog title on open", async () => {
    setup();
    openSignup();
    const title = await screen.findByRole("heading", { name: "Sign up to start listening" });
    await waitFor(() => expect(title).toHaveFocus());
  });
});

describe("useRequireListener", () => {
  it("an identity change closes the gate and silently drops an action waiting on the old user", async () => {
    server.use(http.get(`${API}/me`, () => delay("infinite")));
    const { result } = setup();
    let allowed: Promise<boolean> = Promise.resolve(true);
    act(() => {
      allowed = result.current("play");
      useGate.getState().openVerify("old@example.com");
    });
    act(() => applyIdentity(lastQc, null));
    await expect(allowed).resolves.toBe(false);
    expect(useGate.getState().state.open).toBe(false);
    expect(toast.error).not.toHaveBeenCalled();
  });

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
    window.history.pushState({}, "", "/browse?genre=poetry&sort=newest");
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

  it("play refetches a cached unverified me, so verifying in another tab unblocks it", async () => {
    server.use(http.get(`${API}/me`, () => ok(user(true))));
    const { result } = setup();
    lastQc.setQueryData(qk.me, user(false));
    let allowed = false;
    await act(async () => {
      allowed = await result.current("play");
    });
    expect(allowed).toBe(true);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("play still uses the fresh cache when me is already verified", async () => {
    let calls = 0;
    server.use(
      http.get(`${API}/me`, () => {
        calls++;
        return ok(user(true));
      }),
    );
    const { result } = setup();
    lastQc.setQueryData(qk.me, user(true));
    await act(async () => {
      await result.current("play");
    });
    expect(calls).toBe(0);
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

  it("renders the same content as a bottom sheet below md", async () => {
    media.desktop = false;
    server.use(http.get(`${API}/me`, () => fail(401, "Unauthorized")));
    const { result } = setup();
    await act(async () => {
      await result.current("play");
    });
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Sign up to start listening" })).toBeInTheDocument();
  });

  it("toasts and resolves false when /me fails with a server error", async () => {
    server.use(http.get(`${API}/me`, () => fail(500, "Server exploded")));
    const { result } = setup();
    let allowed = true;
    await act(async () => {
      allowed = await result.current("play");
    });
    expect(allowed).toBe(false);
    expect(toast.error).toHaveBeenCalledWith("Server exploded");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("tracks returnTo when reopened after navigating", async () => {
    server.use(http.get(`${API}/me`, () => fail(401, "Unauthorized")));
    const { result } = setup();
    await act(async () => {
      await result.current("play");
    });
    expect(await screen.findByRole("link", { name: "Sign up free" })).toHaveAttribute(
      "href",
      "/sign-up?returnTo=%2Fbooks%2Fx",
    );
    act(() => useGate.getState().close());
    window.history.pushState({}, "", "/browse?genre=poetry");
    await act(async () => {
      await result.current("play");
    });
    expect(await screen.findByRole("link", { name: "Sign up free" })).toHaveAttribute(
      "href",
      expect.stringContaining("returnTo=%2Fbrowse%3Fgenre%3Dpoetry"),
    );
  });
});
