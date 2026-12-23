import { useQuery } from "@tanstack/react-query";
import { render, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./api-error";
import { authClient } from "./auth-client";
import { QueryProvider, resetBannedHandled } from "./query-client";

const replace = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));
vi.mock("./auth-client", () => ({ authClient: { signOut: vi.fn().mockResolvedValue(undefined) } }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn() }) }));

beforeEach(() => {
  resetBannedHandled();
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
  });
});
