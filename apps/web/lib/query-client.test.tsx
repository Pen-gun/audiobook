import { MutationObserver } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { ApiError } from "./api-error";
import { makeQueryClient } from "./query-client";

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
