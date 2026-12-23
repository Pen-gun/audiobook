import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { useSignOut } from "./use-sign-out";

const auth = vi.hoisted(() => ({ signOut: vi.fn() }));
vi.mock("@/lib/auth-client", () => ({ authClient: { signOut: auth.signOut } }));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>;
}

describe("useSignOut", () => {
  it("ignores a second call while one is in flight", async () => {
    let release!: () => void;
    auth.signOut.mockReturnValue(new Promise((r) => (release = () => r({ data: null, error: null }))));
    const { result } = renderHook(() => useSignOut(), { wrapper });
    let first!: Promise<void>;
    act(() => {
      first = result.current.signOut();
      void result.current.signOut();
    });
    expect(auth.signOut).toHaveBeenCalledTimes(1);
    expect(result.current.pending).toBe(true);
    await act(async () => {
      release();
      await first;
    });
    expect(result.current.pending).toBe(false);
  });

  it("allows another attempt after a failure", async () => {
    auth.signOut.mockReset();
    auth.signOut.mockRejectedValue(new Error("down"));
    const { result } = renderHook(() => useSignOut(), { wrapper });
    await act(() => result.current.signOut());
    await act(() => result.current.signOut());
    expect(auth.signOut).toHaveBeenCalledTimes(2);
  });
});
