"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { SectionError } from "@/components/states/section-error";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { LoadMoreButton } from "@/features/admin/components/load-more-button";
import { stacked } from "@/features/admin/stacked-table";
import type { ImportJob } from "@/lib/api-types";
import { cn } from "@/lib/utils";
import type { useImportJobs } from "../api/use-import-jobs";
import { titleMemo } from "../title-memo";
import { JobStatusBadge } from "./job-status-badge";

const SKELETON_ROWS = 3;

// In the viewer's time zone. The jobs are only ever fetched in the browser, so no server text can differ.
const startedFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function JobError({ error }: { error: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col items-start gap-1 md:max-w-sm">
      <p className={cn("text-small max-w-full break-words text-destructive [overflow-wrap:anywhere]", !open && "line-clamp-2")}>
        {error}
      </p>
      <Button variant="link" size="sm" className="h-auto px-0" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "Hide error" : "Show error"}
      </Button>
    </div>
  );
}

function JobRow({ job, canOpenBooks }: { job: ImportJob; canOpenBooks: boolean }) {
  const title = job.title ?? titleMemo.get(job.externalId);
  return (
    <TableRow className={stacked.inlineRow}>
      <TableCell className={cn(stacked.cell, stacked.lead, "break-words")}>
        {title ? <p className="font-medium">{title}</p> : null}
        <p className="text-muted-foreground">#{job.externalId}</p>
      </TableCell>
      <TableCell className={stacked.cell}>
        <JobStatusBadge status={job.status} />
      </TableCell>
      <TableCell className={cn(stacked.cell, "whitespace-nowrap max-md:text-muted-foreground")}>
        {startedFormat.format(new Date(job.createdAt))}
      </TableCell>
      <TableCell className={cn(stacked.cell, "empty:max-md:hidden", job.status === "FAILED" && "max-md:w-full")}>
        {job.status === "DONE" && job.bookId && canOpenBooks ? (
          <Link
            href={`/admin/books/${job.bookId}`}
            className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
          >
            Open book
            {title ? <span className="sr-only">: {title}</span> : null}
            <ArrowRight aria-hidden className="size-4" />
          </Link>
        ) : null}
        {job.status === "FAILED" && job.error ? <JobError error={job.error} /> : null}
      </TableCell>
    </TableRow>
  );
}

export function RecentImports({
  list,
  jobs,
  canOpenBooks,
}: {
  list: ReturnType<typeof useImportJobs>;
  jobs: readonly ImportJob[];
  canOpenBooks: boolean;
}) {
  return (
    <section aria-labelledby="recent-imports">
      <h2 id="recent-imports" className="text-h2 mb-4">
        Recent imports
      </h2>
      {list.isError && !list.data ? (
        <SectionError message="We couldn't load imports." onRetry={() => void list.refetch()} />
      ) : list.data && jobs.length === 0 ? (
        <p className="text-body text-muted-foreground">No imports yet.</p>
      ) : (
        <>
          <Table aria-labelledby="recent-imports" aria-busy={!list.data || undefined} className={stacked.table}>
            <TableHeader className={stacked.header}>
              <TableRow className="h-10">
                <TableHead>Book</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Started</TableHead>
                <TableHead>
                  <span className="sr-only">Details</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className={stacked.body}>
              {list.data
                ? jobs.map((job) => <JobRow key={job.id} job={job} canOpenBooks={canOpenBooks} />)
                : Array.from({ length: SKELETON_ROWS }, (_, i) => (
                    <TableRow key={i} className={stacked.row}>
                      <TableCell colSpan={4} className="max-md:block max-md:w-full max-md:p-0">
                        <Skeleton className="h-9 w-full max-w-lg" />
                      </TableCell>
                    </TableRow>
                  ))}
            </TableBody>
          </Table>
          <LoadMoreButton query={list} />
        </>
      )}
    </section>
  );
}
