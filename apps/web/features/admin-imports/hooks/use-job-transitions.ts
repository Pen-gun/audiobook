"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import type { ImportJob } from "@/lib/api-types";
import { isActive } from "../api/use-import-jobs";

/**
 * Toasts when a job this page saw queued or running turns out done, and refreshes the admin book list, which
 * has a new draft. A job that was done when it first appeared says nothing. `jobs` is undefined until the
 * list has loaded. The toast links to the book only when `canOpenBooks`.
 */
export function useJobTransitions(jobs: readonly ImportJob[] | undefined, canOpenBooks: boolean): void {
  const qc = useQueryClient();
  const router = useRouter();
  const active = useRef(new Set<string>());

  useEffect(() => {
    if (!jobs) {
      active.current.clear(); // the cache was reset, for example for another user
      return;
    }
    for (const job of jobs) {
      if (isActive(job)) {
        active.current.add(job.id);
      } else if (active.current.delete(job.id) && job.status === "DONE") {
        const { bookId } = job;
        toast("Import finished. The book is ready as a draft.", {
          id: `import-done-${job.id}`,
          action:
            bookId && canOpenBooks
              ? { label: "Open", onClick: () => router.push(`/admin/books/${bookId}`) }
              : undefined,
        });
        void qc.invalidateQueries({ queryKey: ["admin", "books"] });
      }
    }
  }, [jobs, canOpenBooks, qc, router]);
}
