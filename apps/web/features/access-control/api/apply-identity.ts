import { hashKey, notifyManager, type QueryClient } from "@tanstack/react-query";
import type { Me } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";
import { meQueryFn } from "./use-me";

export type IdentityChange = {
  /**
   * A refetch found that a signed-out tab now has a user (signed in from another tab). There is no previous
   * user, and the action that asked for `me` is the new user's own, so it must go on.
   */
  signedInElsewhere: boolean;
};

const resets = new Set<(change: IdentityChange) => void>();
/** Bumped by every identity change, so a slower, older one cannot overwrite a newer one. */
let epoch = 0;
const meHash = hashKey(qk.me);
/** Whose data each cache holds: a user id, null when signed out, no entry while that is unknown. */
const holder = new WeakMap<QueryClient, string | null>();
const idOf = (me: Me | null) => me?.user.id ?? null;

/**
 * Registers a reset for state that belongs to the signed-in user but lives outside the query cache
 * (a module-level store or Set). Call it next to that state, at module level. Returns an unregister function.
 */
export function onIdentityChange(reset: (change: IdentityChange) => void): () => void {
  resets.add(reset);
  return () => void resets.delete(reset);
}

/**
 * Forgets everything that belonged to the previous user. Removing a query cancels its fetch, so a late
 * response is dropped. A query with a mounted observer is reset instead: an observer keeps showing the
 * last result of a query that was only removed.
 */
function purge(qc: QueryClient, change: IdentityChange = { signedInElsewhere: false }): void {
  epoch += 1;
  holder.delete(qc);
  notifyManager.batch(() => {
    const cache = qc.getQueryCache();
    for (const query of cache.getAll()) {
      if (query.getObserversCount() > 0) query.reset();
      else cache.remove(query);
    }
  });
  for (const reset of resets) reset(change);
}

function replaceIdentity(qc: QueryClient, me: Me | null, change?: IdentityChange): void {
  notifyManager.batch(() => {
    purge(qc, change);
    holder.set(qc, idOf(me)); // before writing `me`, so watchIdentity sees nothing new in it
    qc.setQueryData(qk.me, me);
  });
}

function refetchMounted(qc: QueryClient): void {
  void qc.refetchQueries({ type: "active", predicate: (query) => query.queryHash !== meHash });
}

/**
 * Changes the signed-in user on purpose (sign-out, a ban, adoptSession): purges the previous user's data,
 * then seeds `me`. Mounted queries refetch for the new user. With `null` nothing refetches: the caller must
 * navigate away. A change nobody announced is caught by watchIdentity.
 */
export function applyIdentity(qc: QueryClient, me: Me | null): void {
  replaceIdentity(qc, me);
  if (me) refetchMounted(qc);
}

/**
 * Catches a user change that did not come through applyIdentity: any `me` that arrives in the cache with
 * another user id than before (signed in, out, or as someone else in a second tab) purges the same way.
 * Mounted queries always refetch here, signed out too, since no caller navigates away.
 * makeQueryClient calls it once per client.
 */
export function watchIdentity(qc: QueryClient): void {
  qc.getQueryCache().subscribe((event) => {
    if (event.type !== "added" && event.type !== "updated") return;
    if (event.query.queryHash !== meHash) return;
    const me = event.query.state.data as Me | null | undefined;
    if (me === undefined) return;
    const before = holder.get(qc);
    if (before === idOf(me)) return;
    if (before === undefined) {
      holder.set(qc, idOf(me)); // the first `me`, or the first one after a purge
      return;
    }
    replaceIdentity(qc, me, { signedInElsewhere: before === null });
    refetchMounted(qc);
  });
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
