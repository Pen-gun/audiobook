import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import { http } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Me } from "@/lib/api-types";
import { makeQueryClient } from "@/lib/query-client";
import { qk } from "@/lib/query-keys";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";
import { adoptSession, applyIdentity, onIdentityChange } from "./api/apply-identity";
import { meQueryFn, useMe } from "./api/use-me";
import { usePermissions } from "./api/use-permissions";

const user = (id: string) =>
  ({
    user: { id, name: id, email: `${id}@x.com`, image: null, emailVerified: true, isSuperAdmin: false },
    roles: [],
  }) as Me;
const A = user("ann");
const B = user("bob");

let qc: ReturnType<typeof makeQueryClient>;
beforeEach(() => {
  qc = makeQueryClient({ onBanned: () => {}, retryDelay: 0 });
});

/** A page with the user's name, permissions and bookmarks mounted. `bookmarks` answers each fetch. */
function Page({ bookmarks }: { bookmarks: () => Promise<string> }) {
  const me = useMe();
  const perms = usePermissions();
  const marks = useQuery({ queryKey: qk.bookmarks("b1"), queryFn: bookmarks });
  return (
    <p>
      {`me=${me.isPending ? "pending" : (me.data?.user.name ?? "none")}`} {`perms=${perms.permissions.join(",")}`}{" "}
      {`marks=${marks.data ?? "none"}`}
    </p>
  );
}

function mountAs(me: Me, bookmarks: () => Promise<string>) {
  qc.setQueryData(qk.me, me);
  qc.setQueryData(qk.permissions, { isSuperAdmin: false, permissions: ["book:publish"] });
  qc.setQueryData(qk.bookmarks("b1"), `${me.user.name}'s`);
  render(
    <QueryClientProvider client={qc}>
      <Page bookmarks={bookmarks} />
    </QueryClientProvider>,
  );
}

describe("applyIdentity", () => {
  it("removes user A's bookmarks and permissions from the cache when B signs in", () => {
    qc.setQueryData(qk.me, A);
    qc.setQueryData(qk.permissions, { isSuperAdmin: true, permissions: [] });
    qc.setQueryData(qk.bookmarks("b1"), ["A's note"]);
    applyIdentity(qc, B);
    expect(qc.getQueryData(qk.me)).toEqual(B);
    expect(qc.getQueryData(qk.permissions)).toBeUndefined();
    expect(qc.getQueryData(qk.bookmarks("b1"))).toBeUndefined();
  });

  it("mounted observers drop A's data at once, then load B's", async () => {
    server.use(http.get(`${API}/me/permissions`, () => ok({ isSuperAdmin: false, permissions: ["user:read"] })));
    mountAs(A, () => Promise.resolve("bob's"));
    expect(screen.getByText("me=ann perms=book:publish marks=ann's")).toBeInTheDocument();
    act(() => applyIdentity(qc, B));
    await waitFor(() => expect(screen.getByText(/me=bob/)).toBeInTheDocument());
    expect(screen.queryByText(/ann|book:publish/)).toBeNull();
    expect(await screen.findByText("me=bob perms=user:read marks=bob's")).toBeInTheDocument();
  });

  it("signing out clears a mounted, disabled observer too", async () => {
    mountAs(A, () => Promise.resolve("x"));
    act(() => applyIdentity(qc, null));
    expect(await screen.findByText("me=none perms= marks=none")).toBeInTheDocument();
    expect(qc.getQueryData(qk.me)).toBeNull();
  });

  it("a late response from the old session does not repopulate the cache", async () => {
    let answer!: (v: string) => void;
    const late = qc.fetchQuery({ queryKey: qk.home, queryFn: () => new Promise<string>((r) => (answer = r)) });
    const settled = late.catch(() => undefined);
    const lateMe = qc.fetchQuery({ queryKey: qk.me, queryFn: () => new Promise<Me>((r) => setTimeout(() => r(A), 20)) });
    const settledMe = lateMe.catch(() => undefined);
    applyIdentity(qc, B);
    answer("A's shelf");
    await Promise.all([settled, settledMe]);
    await new Promise((r) => setTimeout(r, 40));
    expect(qc.getQueryData(qk.home)).toBeUndefined();
    expect(qc.getQueryData(qk.me)).toEqual(B);
  });

  it("resets module state registered with onIdentityChange", () => {
    const reset = vi.fn();
    const off = onIdentityChange(reset);
    applyIdentity(qc, null);
    expect(reset).toHaveBeenCalledTimes(1);
    off();
    applyIdentity(qc, null);
    expect(reset).toHaveBeenCalledTimes(1);
  });
});

describe("adoptSession", () => {
  it("purges first: a failed me fetch leaves nobody's data on screen", async () => {
    server.use(http.get(`${API}/me`, () => fail(404, "nope")));
    mountAs(A, () => new Promise(() => {}));
    let error: unknown;
    await act(async () => {
      const pending = adoptSession(qc).catch((e: unknown) => (error = e));
      // Gone before the request has answered.
      expect(qc.getQueryData(qk.me)).toBeUndefined();
      await pending;
    });
    expect(error).toMatchObject({ status: 404 });
    await waitFor(() => expect(screen.getByText("me=none perms= marks=none")).toBeInTheDocument());
  });

  it("returns and applies the new user", async () => {
    server.use(http.get(`${API}/me`, () => ok(B)));
    qc.setQueryData(qk.me, A);
    qc.setQueryData(qk.home, "A's shelf");
    await expect(adoptSession(qc)).resolves.toEqual(B);
    expect(qc.getQueryData(qk.me)).toEqual(B);
    expect(qc.getQueryData(qk.home)).toBeUndefined();
  });

  it("a slower, older adoption does not overwrite a newer identity", async () => {
    server.use(
      http.get(`${API}/me`, async () => {
        await new Promise((r) => setTimeout(r, 30));
        return ok(A);
      }),
    );
    const old = adoptSession(qc);
    applyIdentity(qc, B);
    await old;
    expect(qc.getQueryData(qk.me)).toEqual(B);
  });
});

describe("a refetch of me that returns someone else", () => {
  let reset: ReturnType<typeof vi.fn<() => void>>;
  beforeEach(() => {
    reset = vi.fn<() => void>();
    return onIdentityChange(reset);
  });

  /** Answers GET /me and counts the requests. */
  function serveMe(answer: () => ReturnType<typeof ok>) {
    const calls = { count: 0 };
    server.use(
      http.get(`${API}/me`, () => {
        calls.count += 1;
        return answer();
      }),
      http.get(`${API}/me/permissions`, () => ok({ isSuperAdmin: false, permissions: ["user:read"] })),
    );
    return calls;
  }
  const signedOut = () => fail(401, "Unauthorized");
  const settle = () => new Promise((r) => setTimeout(r, 40));

  it("purges A's data and loads B's, once", async () => {
    const calls = serveMe(() => ok(B));
    mountAs(A, () => Promise.resolve("bob's"));
    qc.setQueryData(qk.home, "A's shelf"); // not mounted
    const frames: string[] = [];
    const watch = new MutationObserver(() => frames.push(document.body.textContent!));
    watch.observe(document.body, { subtree: true, characterData: true, childList: true });
    await act(() => qc.invalidateQueries({ queryKey: qk.me, exact: true }));
    expect(await screen.findByText("me=bob perms=user:read marks=bob's")).toBeInTheDocument();
    await act(settle);
    watch.disconnect();
    expect(frames.filter((f) => f.includes("me=bob") && /ann|book:publish/.test(f))).toEqual([]);
    expect(qc.getQueryData(qk.home)).toBeUndefined();
    expect(reset).toHaveBeenCalledTimes(1);
    expect(calls.count).toBe(1);
  });

  it("signed out elsewhere: purges, and what is still mounted loads again", async () => {
    const calls = serveMe(signedOut);
    mountAs(A, () => Promise.resolve("public"));
    await act(() => qc.invalidateQueries({ queryKey: qk.me, exact: true }));
    expect(await screen.findByText("me=none perms= marks=public")).toBeInTheDocument();
    await act(settle);
    expect(reset).toHaveBeenCalledTimes(1);
    expect(calls.count).toBe(1);
  });

  it("signed in elsewhere: purges, and the caller of the fetch gets the new user", async () => {
    serveMe(() => ok(B));
    qc.setQueryData(qk.me, null);
    qc.setQueryData(qk.home, "landing");
    await expect(qc.fetchQuery({ queryKey: qk.me, queryFn: meQueryFn, staleTime: 0 })).resolves.toEqual(B);
    expect(qc.getQueryData(qk.me)).toEqual(B);
    expect(qc.getQueryData(qk.home)).toBeUndefined();
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it("the first me, and the same user with changed details, purge nothing", async () => {
    serveMe(() => ok(A));
    qc.setQueryData(qk.home, "shelf");
    await qc.fetchQuery({ queryKey: qk.me, queryFn: meQueryFn });
    const renamed = { ...A, user: { ...A.user, name: "Ann B." } };
    serveMe(() => ok(renamed));
    await qc.fetchQuery({ queryKey: qk.me, queryFn: meQueryFn, staleTime: 0 });
    expect(qc.getQueryData(qk.me)).toEqual(renamed);
    expect(qc.getQueryData(qk.home)).toBe("shelf");
    expect(reset).not.toHaveBeenCalled();
  });

  it("after a failed adoption the retried me does not purge again", async () => {
    let up = false;
    serveMe(() => (up ? ok(B) : fail(404, "nope")));
    mountAs(A, () => Promise.resolve("bob's"));
    await act(async () => {
      const adoption = adoptSession(qc).catch(() => undefined);
      await adoption;
      up = true;
    });
    await act(() => qc.refetchQueries({ queryKey: qk.me, exact: true }));
    expect(await screen.findByText("me=bob perms=user:read marks=bob's")).toBeInTheDocument();
    expect(reset).toHaveBeenCalledTimes(1);
  });
});
