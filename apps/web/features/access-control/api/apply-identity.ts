import { hashKey, notifyManager, type QueryClient } from "@tanstack/react-query";
import type { Me } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";
import { meQueryFn } from "./use-me";

const resets = new Set<() => void>();
/** Bumped by every identity change, so a slower, older one cannot overwrite a newer one. */
let epoch = 0;

/**
 * Registers a reset for state that belongs to the signed-in user but lives outside the query cache
 * (a module-level store or Set). Call it next to that state, at module level. Returns an unregister function.
 */
export function onIdentityChange(reset: () => void): () => void {
  resets.add(reset);
  return () => void resets.delete(reset);
}

/**
 * Forgets everything that belonged to the previous user. Removing a query cancels its fetch, so a late
 * response is dropped. A query with a mounted observer is reset instead: an observer keeps showing the
 * last result of a query that was only removed.
 */
function purge(qc: QueryClient): void {
  epoch += 1;
  notifyManager.batch(() => {
    const cache = qc.getQueryCache();
    for (const query of cache.getAll()) {
      if (query.getObserversCount() > 0) query.reset();
      else cache.remove(query);
    }
  });
  for (const reset of resets) reset();
}

/**
 * The only way the signed-in user changes in the client: purges the previous user's data, then seeds `me`.
 * Mounted queries refetch for the new user. With `null` nothing refetches: the caller must navigate away.
 */
export function applyIdentity(qc: QueryClient, me: Me | null): void {
  notifyManager.batch(() => {
    purge(qc);
    qc.setQueryData(qk.me, me);
  });
  if (!me) return;
  const meHash = hashKey(qk.me);
  void qc.refetchQueries({ type: "active", predicate: (query) => query.queryHash !== meHash });
}

/**
 * After the API set a new session cookie (sign-in, sign-up, email verification): purges first, so the
 * previous user is gone even if fetching the new `me` fails, then applies it. Rejects when that fetch fails.
 */
export async function adoptSession(qc: QueryClient): Promise<Me | null> {
  purge(qc);
  const started = epoch;
  let me: Me | null;
  try {
    // Not through the query cache: the global handler would treat a banned sign-in as a ban mid-session.
    me = await meQueryFn();
  } catch (error) {
    if (epoch === started) void qc.refetchQueries({ type: "active" });
    throw error;
  }
  if (epoch === started) applyIdentity(qc, me);
  return me;
}
