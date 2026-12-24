"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { qk } from "@/lib/query-keys";
import { isSessionEnding } from "@/lib/session-end";
import { useMe } from "./use-me";

/**
 * For pages whose server part redirects signed-out visitors. When the user is gone while the page is open, the
 * page is rendered again on the server, which sends them to sign-in with `returnTo`. Returns true meanwhile,
 * so the page can hide its content. A sign-out or a ban leaves the page itself and is not disturbed.
 */
export function useSignedOutRedirect(): boolean {
  const qc = useQueryClient();
  const router = useRouter();
  const signedOut = useMe().data === null;

  useEffect(() => {
    if (!signedOut || isSessionEnding()) return;
    router.refresh();
    // If the server does not redirect, the session is alive (signed in from another tab) and `me` was old.
    void qc.invalidateQueries({ queryKey: qk.me, exact: true });
  }, [signedOut, router, qc]);

  return signedOut;
}
