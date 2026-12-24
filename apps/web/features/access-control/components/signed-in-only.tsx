"use client";

import type { ReactNode } from "react";
import { useSignedOutRedirect } from "../api/use-signed-out-redirect";

/** The live half of a page's server-side sign-in check: see useSignedOutRedirect. */
export function SignedInOnly({ children }: { children: ReactNode }) {
  return useSignedOutRedirect() ? null : children;
}
