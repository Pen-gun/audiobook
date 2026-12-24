import { useQuery, useQueryClient } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { http } from "msw";
import { useState } from "react";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";
import { ApiError } from "./api-error";
import { authClient } from "./auth-client";
import { QueryProvider } from "./query-client";
import { qk } from "./query-keys";

const replace = vi.hoisted(() => vi.fn());
const refresh = vi.hoisted(() => vi.fn());
const reloadPage = vi.hoisted(() => vi.fn());
vi.mock("./navigation", () => ({ reloadPage }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, refresh }), usePathname: () => "/books/x" }));
vi.mock("./auth-client", () => ({ authClient: { signOut: vi.fn().mockResolvedValue(undefined) } }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn() }) }));

beforeEach(() => {
  vi.clearAllMocks();
});

function Two() {
  const banned = () => Promise.reject(new ApiError("Account banned", 403, "BANNED"));
  useQuery({ queryKey: ["a"], queryFn: banned });
  useQuery({ queryKey: ["b"], queryFn: banned });
  return null;
}

describe("QueryProvider", () => {
  it("a BANNED error from several queries signs out once, then toasts, then redirects", async () => {
    render(
      <QueryProvider>
        <Two />
      </QueryProvider>,
    );
    await waitFor(() => expect(replace).toHaveBeenCalledTimes(1));
    expect(authClient.signOut).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith("Your account has been suspended.");
    expect(replace).toHaveBeenCalledWith("/sign-in");
    const [out, toasted, redirected] = [
      vi.mocked(authClient.signOut).mock.invocationCallOrder[0]!,
      vi.mocked(toast).mock.invocationCallOrder[0]!,
      replace.mock.invocationCallOrder[0]!,
    ];
    expect(out).toBeLessThan(toasted);
    expect(toasted).toBeLessThan(redirected);
    // Drops the rendered pages Back would show.
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("a ban takes the user's data off screen, mounted observers included", async () => {
    let ban = false;
    function Page() {
      const qc = useQueryClient();
      const shelf = useQuery({
        queryKey: ["library", "saved"],
        queryFn: () => (ban ? Promise.reject(new ApiError("Account banned", 403, "BANNED")) : Promise.resolve("Ann's shelf")),
      });
      return <button onClick={() => void qc.invalidateQueries()}>{shelf.data ?? "empty"}</button>;
    }
    render(
      <QueryProvider>
        <Page />
      </QueryProvider>,
    );
    const button = await screen.findByText("Ann's shelf");
    ban = true;
    button.click();
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/sign-in"));
    expect(await screen.findByText("empty")).toBeInTheDocument();
  });

  describe("a page restored from the back/forward cache", () => {
    const ann = { user: { id: "ann" }, roles: [] };
    function restore(persisted: boolean) {
      window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted }));
    }
    async function mountAs(me: unknown) {
      function Seed() {
        const qc = useQueryClient();
        useState(() => qc.setQueryData(qk.me, me));
        return null;
      }
      render(
        <QueryProvider>
          <Seed />
        </QueryProvider>,
      );
    }

    it("reloads when the user has signed out since", async () => {
      server.use(http.get(`${API}/me`, () => fail(401, "Unauthorized")));
      await mountAs(ann);
      restore(true);
      await waitFor(() => expect(reloadPage).toHaveBeenCalledTimes(1));
    });

    it("stays when the user is the same, or on a normal page load", async () => {
      let calls = 0;
      server.use(
        http.get(`${API}/me`, () => {
          calls += 1;
          return ok(ann);
        }),
      );
      await mountAs(ann);
      restore(false);
      restore(true);
      await waitFor(() => expect(calls).toBe(1));
      await new Promise((r) => setTimeout(r, 30));
      expect(calls).toBe(1);
      expect(reloadPage).not.toHaveBeenCalled();
    });
  });
});
