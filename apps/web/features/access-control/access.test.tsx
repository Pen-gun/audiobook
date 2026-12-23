import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, renderHook, screen, waitFor } from "@testing-library/react";
import { http } from "msw";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";
import { useMe } from "./api/use-me";
import { usePermissions } from "./api/use-permissions";
import { refreshAuthState } from "./api/refresh-auth-state";
import { Can } from "./components/can";

const me = { id: "u1", name: "Ann", email: "a@b.c", image: null };

function makeClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}
function wrapper(qc = makeClient()) {
  return function W({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  };
}
function signedIn(perms: { isSuperAdmin: boolean; permissions: string[] }) {
  server.use(
    http.get(`${API}/me`, () => ok(me)),
    http.get(`${API}/me/permissions`, () => ok(perms)),
  );
}

describe("useMe", () => {
  it("returns null on 401", async () => {
    server.use(http.get(`${API}/me`, () => fail(401, "Unauthorized")));
    const { result } = renderHook(() => useMe(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
    expect(result.current.isError).toBe(false);
  });

  it("rethrows non-401 errors", async () => {
    server.use(http.get(`${API}/me`, () => fail(404, "nope")));
    const { result } = renderHook(() => useMe(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});

describe("usePermissions", () => {
  it("super admin can everything", async () => {
    signedIn({ isSuperAdmin: true, permissions: [] });
    const { result } = renderHook(() => usePermissions(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.can("role:manage")).toBe(true);
  });

  it("canAny", async () => {
    signedIn({ isSuperAdmin: false, permissions: ["book:update:own"] });
    const { result } = renderHook(() => usePermissions(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.canAny("book:update:any", "book:update:own")).toBe(true);
    expect(result.current.can("book:update:any")).toBe(false);
  });

  it("signed out: can() is false and permissions are not fetched", async () => {
    const permsHandler = vi.fn(() => ok({ isSuperAdmin: true, permissions: [] }));
    server.use(http.get(`${API}/me`, () => fail(401, "Unauthorized")), http.get(`${API}/me/permissions`, permsHandler));
    const { result } = renderHook(() => usePermissions(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.can("role:manage")).toBe(false);
    expect(permsHandler).not.toHaveBeenCalled();
  });
});

describe("<Can>", () => {
  it("hides children for a listener", async () => {
    signedIn({ isSuperAdmin: false, permissions: [] });
    render(
      <Can perm="book:publish" fallback={<span>denied</span>}>
        secret
      </Can>,
      { wrapper: wrapper() },
    );
    await screen.findByText("denied");
    expect(screen.queryByText("secret")).toBeNull();
  });

  it("renders the fallback while loading", () => {
    signedIn({ isSuperAdmin: true, permissions: [] });
    render(
      <Can perm="book:publish" fallback={<span>wait</span>}>
        secret
      </Can>,
      { wrapper: wrapper() },
    );
    expect(screen.getByText("wait")).toBeInTheDocument();
    expect(screen.queryByText("secret")).toBeNull();
  });

  it("shows children when allowed, via perm or anyOf", async () => {
    signedIn({ isSuperAdmin: false, permissions: ["book:publish"] });
    render(
      <>
        <Can perm="book:publish"><i>one</i></Can>
        <Can anyOf={["role:manage", "book:publish"]}><b>two</b></Can>
      </>,
      { wrapper: wrapper() },
    );
    await screen.findByText("one");
    expect(screen.getByText("two")).toBeInTheDocument();
  });

  it("with no props renders children only when signed in", async () => {
    signedIn({ isSuperAdmin: false, permissions: [] });
    const a = render(<Can>in</Can>, { wrapper: wrapper() });
    await screen.findByText("in");
    a.unmount();
    server.use(http.get(`${API}/me`, () => fail(401, "Unauthorized")));
    render(<Can fallback={<span>out</span>}>in</Can>, { wrapper: wrapper() });
    await screen.findByText("out");
    expect(screen.queryByText("in")).toBeNull();
  });
});

describe("refreshAuthState", () => {
  it("invalidates every query", async () => {
    const qc = makeClient();
    const spy = vi.spyOn(qc, "invalidateQueries");
    await refreshAuthState(qc);
    expect(spy).toHaveBeenCalledWith();
  });
});
