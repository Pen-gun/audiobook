import type { QueryClient } from "@tanstack/react-query";

/** After sign-in, sign-up, sign-out or email verification: refetch me, permissions, home, progress... */
export function refreshAuthState(qc: QueryClient): Promise<void> {
  return qc.invalidateQueries();
}
