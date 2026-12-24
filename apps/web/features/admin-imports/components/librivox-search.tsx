"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useQueryState } from "nuqs";
import { useId, useState, type FormEvent } from "react";
import { SectionError } from "@/components/states/section-error";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { hasCode } from "@/features/admin/mutation-helpers";
import { stacked } from "@/features/admin/stacked-table";
import { clean } from "@/features/search/browse-query";
import type { ImportJob, LibrivoxSearchResult } from "@/lib/api-types";
import { useLibrivoxSearch } from "../api/use-librivox-search";
import { isStarting, useStartImport, useStartingIds } from "../api/use-start-import";
import { titleMemo } from "../title-memo";
import { ResultRow, type RowState } from "./result-row";

const Q_MAX = 200;
const SKELETON_ROWS = 5;

function SearchForm({ q, searching, onSearch }: { q: string | null; searching: boolean; onSearch: (q: string) => void }) {
  const [text, setText] = useState(q ?? "");
  // The box follows the URL when that changes (Back), and nothing else.
  const [followed, setFollowed] = useState(q);
  if (q !== followed) {
    setFollowed(q);
    setText(q ?? "");
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const next = clean(text, Q_MAX);
    if (next) onSearch(next);
  }

  return (
    <form role="search" className="flex flex-col gap-2 md:flex-row" onSubmit={submit}>
      <div className="relative md:w-full md:max-w-md">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          aria-label="Search LibriVox"
          placeholder="Search LibriVox by title or author"
          maxLength={Q_MAX}
          value={text}
          onChange={(event) => setText(event.target.value)}
          className="pl-10"
        />
      </div>
      <Button type="submit" loading={searching}>
        Search
      </Button>
    </form>
  );
}

function ResultsTable({ children, busy = false }: { children: React.ReactNode; busy?: boolean }) {
  return (
    <Table aria-label="Search results" aria-busy={busy || undefined} className={stacked.table}>
      <TableHeader className={stacked.header}>
        <TableRow className="h-10">
          <TableHead>Title</TableHead>
          <TableHead>Language</TableHead>
          <TableHead className="text-right">Length</TableHead>
          <TableHead className="text-right">Sections</TableHead>
          <TableHead>
            <span className="sr-only">Import</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody className={stacked.body}>{children}</TableBody>
    </Table>
  );
}

/**
 * What a result's last column shows. The job list (newest first) is ahead of the search result, which knows
 * finished books only and is as old as the search.
 */
function rowState(
  result: LibrivoxSearchResult,
  starting: readonly string[],
  jobs: readonly ImportJob[],
  outcome: "queued" | "imported" | undefined,
): RowState {
  if (starting.includes(result.externalId)) return "starting";
  if (result.alreadyImported || outcome === "imported") return "imported";
  const job = jobs.find((j) => j.externalId === result.externalId);
  if (!job) return outcome ?? "import";
  if (job.status === "FAILED") return "import";
  if (job.status === "DONE") return job.bookId ? "imported" : "import";
  return "queued";
}

/** Search LibriVox and start imports. `jobs` are the known import jobs, newest first. */
export function LibrivoxSearch({ jobs }: { jobs: readonly ImportJob[] }) {
  const qc = useQueryClient();
  const copyId = useId();
  const [raw, setQ] = useQueryState("q", { history: "push" });
  const q = clean(raw, Q_MAX);
  const search = useLibrivoxSearch(q);
  const start = useStartImport();
  const starting = useStartingIds();
  const [copyToStorage, setCopyToStorage] = useState(false);
  // What the API answered per recording, for when the job list does not have it.
  const [outcomes, setOutcomes] = useState<ReadonlyMap<string, "queued" | "imported">>(new Map());

  function onSearch(next: string) {
    if (next === q) void search.refetch({ cancelRefetch: false });
    else void setQ(next);
  }

  async function importBook({ externalId, title }: LibrivoxSearchResult) {
    if (isStarting(qc, externalId)) return;
    titleMemo.set(externalId, title);
    const settle = (outcome: "queued" | "imported") => setOutcomes((old) => new Map(old).set(externalId, outcome));
    try {
      await start.mutateAsync({ externalId, copyToStorage });
      settle("queued");
    } catch (error) {
      if (hasCode(error, "ALREADY_IMPORTED")) settle("imported");
    }
  }

  return (
    <section aria-label="Search LibriVox" className="flex flex-col gap-6">
      <SearchForm q={q} searching={search.isFetching} onSearch={onSearch} />
      {q === null ? (
        <p className="text-body text-muted-foreground">Search for a title or author to see what&apos;s available.</p>
      ) : search.isError ? (
        <SectionError
          message={
            hasCode(search.error, "LIBRIVOX_UNAVAILABLE")
              ? "LibriVox isn't responding. Try again in a minute."
              : "We couldn't search LibriVox."
          }
          onRetry={() => void search.refetch({ cancelRefetch: false })}
        />
      ) : !search.data ? (
        <ResultsTable busy>
          {Array.from({ length: SKELETON_ROWS }, (_, i) => (
            <TableRow key={i} className={stacked.row}>
              <TableCell colSpan={5} className="max-md:block max-md:w-full max-md:p-0">
                <Skeleton className="h-9 w-full max-w-lg" />
              </TableCell>
            </TableRow>
          ))}
        </ResultsTable>
      ) : search.data.length === 0 ? (
        <p role="status" className="text-body">{`Nothing on LibriVox matches "${q}".`}</p>
      ) : (
        <ResultsTable>
          {search.data.map((result) => (
            <ResultRow
              key={result.externalId}
              result={result}
              state={rowState(result, starting, jobs, outcomes.get(result.externalId))}
              onImport={() => void importBook(result)}
            />
          ))}
        </ResultsTable>
      )}
      <div className="flex items-start gap-3">
        <Checkbox
          id={copyId}
          checked={copyToStorage}
          aria-describedby={`${copyId}-helper`}
          onCheckedChange={(value) => setCopyToStorage(value === true)}
        />
        <div className="flex flex-col gap-1">
          <Label htmlFor={copyId}>Copy audio to our storage</Label>
          <p id={`${copyId}-helper`} className="text-small text-muted-foreground">
            Off: chapters stream from LibriVox&apos;s servers. On: we download every file first, which is slower and
            uses storage.
          </p>
        </div>
      </div>
    </section>
  );
}
