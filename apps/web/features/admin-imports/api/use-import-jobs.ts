"use client";

import { useInfiniteQuery, type InfiniteData, type QueryClient } from "@tanstack/react-query";
import type { ImportJob, Paginated } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";

const PAGE_SIZE = "20";

type Jobs = InfiniteData<Paginated<ImportJob>, string | undefined>;

/** Import jobs, newest first. */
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
