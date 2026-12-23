"use client";

import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { ApiError } from "./api-error";
import { authClient } from "./auth-client";

// Once per page load: a module-level flag resets naturally on reload.
let bannedHandled = false;

/** Test-only. */
export function resetBannedHandled() {
  bannedHandled = false;
}

type Opts = { onBanned: () => void; retryDelay?: number };

export function makeQueryClient({ onBanned, retryDelay }: Opts): QueryClient {
  // Returns true when the error was a (handled) ban.
  const handleBanned = (error: unknown): boolean => {
    if (!(error instanceof ApiError) || error.code !== "BANNED") return false;
    if (!bannedHandled) {
      bannedHandled = true;
      onBanned();
    }
    return true;
  };

  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        retry: (failureCount, error) =>
          failureCount < 2 && error instanceof ApiError && (error.status === 0 || error.status >= 500),
        ...(retryDelay !== undefined ? { retryDelay } : {}),
      },
    },
    queryCache: new QueryCache({
      onError: (error) => {
        handleBanned(error);
      },
    }),
    mutationCache: new MutationCache({
      onError: (error, _vars, _ctx, mutation) => {
        if (handleBanned(error)) return;
        if (mutation.meta?.toast === false) return;
        if (error instanceof ApiError) toast.error(error.message);
      },
    }),
  });
}

export function QueryProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [queryClient] = useState(() =>
    makeQueryClient({
      onBanned: () => {
        void (async () => {
          try {
            await authClient.signOut();
          } finally {
            queryClient.clear();
            toast("Your account has been suspended.");
            router.replace("/sign-in");
          }
        })();
      },
    }),
  );
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
