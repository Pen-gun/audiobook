"use client";

import { useInfiniteQuery, type InfiniteData, type QueryClient } from "@tanstack/react-query";
import type { ImportJob, Paginated } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";

const PAGE_SIZE = "20";
const POLL_MS = 5000;

type Jobs = InfiniteData<Paginated<ImportJob>, string | undefined>;

export const isActive = (job: ImportJob) => job.status === "QUEUED" || job.status === "RUNNING";

/**
 * Import jobs, newest first. While a loaded one is queued or running, every loaded page is read again each
 * 5 seconds: jobs run oldest first, so the running one can be on a later page. TanStack Query stops the
 * interval on unmount and skips it while the tab is hidden.
 */
export function useImportJobs() {
  return useInfiniteQuery({
    queryKey: qk.admin.imports.list,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      unwrap(
        client.api.admin.imports.$get(
          { query: { limit: PAGE_SIZE, ...(pageParam ? { cursor: pageParam } : {}) } },
          { init: { signal } },
        ),
      ),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    refetchInterval: (query) => (query.state.data?.pages.some((p) => p.items.some(isActive)) ? POLL_MS : false),
  });
}

/**
 * Puts a job that was just started on top of the list. A list request that started before it is cancelled
 * first: its answer lacks the job. Without a list yet, it is fetched again.
 */
export async function prependJob(qc: QueryClient, job: ImportJob): Promise<void> {
  const queryKey = qk.admin.imports.list;
  await qc.cancelQueries({ queryKey });
  const old = qc.getQueryData<Jobs>(queryKey);
  if (!old) {
    void qc.invalidateQueries({ queryKey });
    return;
  }
  qc.setQueryData<Jobs>(queryKey, {
    ...old,
    pages: old.pages.map((page, i) =>
      i === 0 ? { ...page, items: [job, ...page.items.filter((j) => j.id !== job.id)] } : page,
    ),
  });
}
