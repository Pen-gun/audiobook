"use client";

import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useEventListener } from "usehooks-ts";
import { applyIdentity, watchIdentity } from "@/features/access-control/api/apply-identity";
import { meQueryFn } from "@/features/access-control/api/use-me";
import { ApiError } from "./api-error";
import type { Me } from "./api-types";
import { authClient } from "./auth-client";
import { reloadPage } from "./navigation";
import { qk } from "./query-keys";

type Opts = {
  /** Runs once per ban burst. The burst ends when the returned promise settles. */
  onBanned: (client: QueryClient) => void | Promise<void>;
  retryDelay?: number;
};

/** Client-only: the ban flag lives in the closure of the returned client. Never share one across requests. */
export function makeQueryClient({ onBanned, retryDelay }: Opts): QueryClient {
  let bannedHandled = false;

  // Returns true when the error was a (handled) ban.
  const handleBanned = (error: unknown): boolean => {
    if (!(error instanceof ApiError) || error.code !== "BANNED") return false;
    if (!bannedHandled) {
      bannedHandled = true;
      const reset = () => {
        bannedHandled = false;
      };
      try {
        Promise.resolve(onBanned(client)).then(reset, reset);
      } catch {
        reset();
      }
    }
    return true;
  };

  const client = new QueryClient({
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
  watchIdentity(client);
  return client;
}

export function QueryProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  // Resolves when the redirect lands, so the ban burst ends only once the page has changed.
  const navigated = useRef<(() => void) | null>(null);
  useEffect(() => {
    navigated.current?.();
    navigated.current = null;
  }, [pathname]);
  const [queryClient] = useState(() =>
    makeQueryClient({
      onBanned: async (client) => {
        // At once, not after the request: a hanging sign-out must not keep the user's data on screen.
        applyIdentity(client, null);
        try {
          await authClient.signOut();
        } finally {
          toast("Your account has been suspended.");
          const landed = new Promise<void>((resolve) => {
            navigated.current = resolve;
          });
          router.replace("/sign-in");
          router.refresh(); // drops the rendered pages Back would show
          await landed;
        }
      },
    }),
  );

  // The back/forward cache restores a whole page as it was, signed-in content included.
  useEventListener("pageshow", async (event) => {
    if (!event.persisted) return;
    const shown = queryClient.getQueryData<Me | null>(qk.me)?.user.id;
    try {
      const me = await meQueryFn();
      if (me?.user.id !== shown) reloadPage();
    } catch {
      // Offline or an API error: nothing to compare with.
    }
  });

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
