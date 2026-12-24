import { MutationObserver, QueryObserver } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { ApiError } from "./api-error";
import type { Me } from "./api-types";
import { makeQueryClient } from "./query-client";
import { qk } from "./query-keys";
import { beginSessionEnd } from "./session-end";

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn() }) }));

const opts = (onBanned = vi.fn()) => ({ onBanned, retryDelay: 0 });

beforeEach(() => {
  vi.clearAllMocks();
});

describe("makeQueryClient", () => {
  it("has the spec defaults", () => {
    const d = makeQueryClient(opts()).getDefaultOptions().queries!;
    expect(d.staleTime).toBe(30_000);
    expect(d.refetchOnWindowFocus).toBe(false);
  });

  it("retries only 0 and 5xx", async () => {
    const qc = makeQueryClient(opts());
    const fail500 = vi.fn().mockRejectedValue(new ApiError("x", 500));
    await qc.fetchQuery({ queryKey: ["a"], queryFn: fail500 }).catch(() => {});
    expect(fail500).toHaveBeenCalledTimes(3);

    const fail404 = vi.fn().mockRejectedValue(new ApiError("x", 404));
    await qc.fetchQuery({ queryKey: ["b"], queryFn: fail404 }).catch(() => {});
    expect(fail404).toHaveBeenCalledTimes(1);

    const fail0 = vi.fn().mockRejectedValue(new ApiError("x", 0));
    await qc.fetchQuery({ queryKey: ["c"], queryFn: fail0 }).catch(() => {});
    expect(fail0).toHaveBeenCalledTimes(3);
  });

  it("banned handled once per burst, and again after the handler finishes", async () => {
    let finish!: () => void;
    const onBanned = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    const qc = makeQueryClient(opts(onBanned));
    const banned = () => Promise.reject(new ApiError("Account banned", 403, "BANNED"));
    await qc.fetchQuery({ queryKey: ["a"], queryFn: banned }).catch(() => {});
    await qc.fetchQuery({ queryKey: ["b"], queryFn: banned }).catch(() => {});
    expect(onBanned).toHaveBeenCalledTimes(1);

    finish();
    await new Promise((r) => setTimeout(r, 0));
    await qc.fetchQuery({ queryKey: ["c"], queryFn: banned }).catch(() => {});
    expect(onBanned).toHaveBeenCalledTimes(2);
  });

  it("a failing handler still resets the flag", async () => {
    const onBanned = vi.fn().mockRejectedValue(new Error("signOut failed"));
    const qc = makeQueryClient(opts(onBanned));
    const banned = () => Promise.reject(new ApiError("Account banned", 403, "BANNED"));
    await qc.fetchQuery({ queryKey: ["a"], queryFn: banned }).catch(() => {});
    await new Promise((r) => setTimeout(r, 0));
    await qc.fetchQuery({ queryKey: ["b"], queryFn: banned }).catch(() => {});
    expect(onBanned).toHaveBeenCalledTimes(2);
  });

  it("queries do not toast", async () => {
    const qc = makeQueryClient(opts());
    await qc.fetchQuery({ queryKey: ["a"], queryFn: () => Promise.reject(new ApiError("nope", 404)) }).catch(() => {});
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("mutation errors toast unless meta.toast false", async () => {
    const qc = makeQueryClient(opts());
    const run = (meta?: Record<string, unknown>) =>
      new MutationObserver(qc, {
        mutationFn: () => Promise.reject(new ApiError("Bad thing", 400)),
        meta,
      })
        .mutate()
        .catch(() => {});
    await run();
    expect(toast.error).toHaveBeenCalledWith("Bad thing");
    vi.clearAllMocks();
    await run({ toast: false });
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("banned mutation calls onBanned and does not toast the message", async () => {
    const onBanned = vi.fn();
    const qc = makeQueryClient(opts(onBanned));
    await new MutationObserver(qc, {
      mutationFn: () => Promise.reject(new ApiError("Account banned", 403, "BANNED")),
    })
      .mutate()
      .catch(() => {});
    expect(onBanned).toHaveBeenCalledTimes(1);
    expect(toast.error).not.toHaveBeenCalled();
  });
});

describe("a 401 from the API", () => {
  const user = { user: { id: "u1" }, roles: [] } as unknown as Me;
  const unauthorized = () => Promise.reject(new ApiError("Unauthorized", 401));
  const settle = () => new Promise((r) => setTimeout(r, 20));

  /** A client signed in as `me`, with `me` on screen. `answer` is what reading it again returns. */
  function signedIn(me: Me | null = user, answer: Me | null = null) {
    const onBanned = vi.fn();
    const qc = makeQueryClient(opts(onBanned));
    qc.setQueryData(qk.me, me);
    const read = vi.fn(async () => answer);
    const stop = new QueryObserver(qc, { queryKey: qk.me, queryFn: read, staleTime: Infinity }).subscribe(() => {});
    return { qc, read, stop, onBanned };
  }
  const mutate = (qc: ReturnType<typeof makeQueryClient>, mutationKey?: string[]) =>
    new MutationObserver(qc, { mutationKey, mutationFn: unauthorized, meta: { toast: false } }).mutate().catch(() => {});

  it("reads `me` once for a burst, and forgets the user when it is gone", async () => {
    const { qc, read, stop } = signedIn();
    qc.setQueryData(["admin", "roles"], ["secret"]);
    await Promise.all([
      qc.fetchQuery({ queryKey: ["a"], queryFn: unauthorized }).catch(() => {}),
      qc.fetchQuery({ queryKey: ["b"], queryFn: unauthorized }).catch(() => {}),
      mutate(qc),
    ]);
    await settle();
    expect(read).toHaveBeenCalledTimes(1);
    expect(qc.getQueryData(qk.me)).toBeNull();
    expect(qc.getQueryData(["admin", "roles"])).toBeUndefined();
    stop();
  });

  it("keeps everything when `me` is still the same user", async () => {
    const { qc, read, stop } = signedIn(user, user);
    qc.setQueryData(["admin", "roles"], ["kept"]);
    await mutate(qc);
    await settle();
    expect(read).toHaveBeenCalledTimes(1);
    expect(qc.getQueryData(["admin", "roles"])).toEqual(["kept"]);
    stop();
  });

  it("does not react to its own `me` requests, or to the player's progress", async () => {
    const { qc, read, stop } = signedIn();
    await qc.fetchQuery({ queryKey: qk.permissions, queryFn: unauthorized }).catch(() => {});
    await qc.fetchQuery({ queryKey: qk.progress.book("b1"), queryFn: unauthorized }).catch(() => {});
    await mutate(qc, ["progress"]);
    await settle();
    expect(read).not.toHaveBeenCalled();
    stop();
  });

  it("does nothing for a visitor who is not signed in", async () => {
    const { qc, read, stop } = signedIn(null);
    await qc.fetchQuery({ queryKey: ["a"], queryFn: unauthorized }).catch(() => {});
    await settle();
    expect(read).not.toHaveBeenCalled();
    stop();
  });

  it("stays out of a sign-out that is under way", async () => {
    const { qc, read, stop } = signedIn();
    const undo = beginSessionEnd();
    await mutate(qc);
    await settle();
    expect(read).not.toHaveBeenCalled();
    undo();
    await mutate(qc);
    await settle();
    expect(read).toHaveBeenCalledTimes(1);
    stop();
  });

  it("leaves a ban to the ban handler", async () => {
    const { qc, read, stop, onBanned } = signedIn();
    await qc
      .fetchQuery({ queryKey: ["a"], queryFn: () => Promise.reject(new ApiError("Account banned", 403, "BANNED")) })
      .catch(() => {});
    await settle();
    expect(onBanned).toHaveBeenCalledTimes(1);
    expect(read).not.toHaveBeenCalled();
    stop();
  });
});
