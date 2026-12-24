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
import { beginSessionEnd, isSessionEnding } from "./session-end";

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

  /**
   * The session ended outside this tab (expired, or a ban, which deletes it): the API then answers a plain
   * 401. `me` is read again, and watchIdentity forgets the user when it comes back null.
   * Left alone: `["me", …]` itself, so there is no loop; `["progress", …]`, which stays silent while the
   * player's stream request opens the sign-up gate (S6); a visitor who is not signed in anyway; and a
   * sign-out or ban that is already under way.
   */
  const checkSession = (error: unknown, key: readonly unknown[] | undefined) => {
    if (!(error instanceof ApiError) || error.status !== 401) return;
    if (key?.[0] === "me" || key?.[0] === "progress") return;
    if (isSessionEnding() || !client.getQueryData<Me | null>(qk.me)) return;
    // Several requests can fail together: they share one read.
    void client.invalidateQueries({ queryKey: qk.me, exact: true }, { cancelRefetch: false });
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
      onError: (error, query) => {
        if (!handleBanned(error)) checkSession(error, query.queryKey);
      },
    }),
    mutationCache: new MutationCache({
      onError: (error, _vars, _ctx, mutation) => {
        if (handleBanned(error)) return;
        checkSession(error, mutation.options.mutationKey);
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
        const undo = beginSessionEnd();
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
          undo();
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
