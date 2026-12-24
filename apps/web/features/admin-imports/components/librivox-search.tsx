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
import { isActive } from "../api/use-import-jobs";
import { useLibrivoxSearch } from "../api/use-librivox-search";
import { isStarting, useStartImport, useStartingIds } from "../api/use-start-import";
import { titleMemo } from "../title-memo";
import { ResultRow, WORDS, type RowState } from "./result-row";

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

/** The API's answer to a start request, for when nothing newer says more. `at` is this browser's clock. */
type Outcome = { state: "queued" | "imported"; at: number };

/**
 * What a result's last column shows, by who knows best:
 * - a request on its way, then a job that is queued or running;
 * - the search result, which knows whether the book exists now. An old finished job does not: its book may
 *   have been deleted since. (When a job finishes here, useJobTransitions marks the results on screen.)
 * - a job that failed can be started again;
 * - last, the remembered answer. "Already imported" counts only until the next search.
 */
function rowState(
  result: LibrivoxSearchResult,
  searchedAt: number,
  starting: readonly string[],
  jobs: readonly ImportJob[],
  outcome: Outcome | undefined,
): RowState {
  if (starting.includes(result.externalId)) return "starting";
  const job = jobs.find((j) => j.externalId === result.externalId);
  if (job && isActive(job)) return "queued";
  if (result.alreadyImported) return "imported";
  if (job?.status === "FAILED") return "import";
  if (outcome?.state === "imported" && outcome.at >= searchedAt) return "imported";
  return !job && outcome?.state === "queued" ? "queued" : "import";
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
  const [outcomes, setOutcomes] = useState<ReadonlyMap<string, Outcome>>(new Map());
  // The recording last acted on: its state is what the live region tells.
  const [acted, setActed] = useState<string | null>(null);

  function onSearch(next: string) {
    if (next === q) void search.refetch({ cancelRefetch: false });
    else void setQ(next);
  }

  async function importBook({ externalId, title }: LibrivoxSearchResult) {
    if (isStarting(qc, externalId)) return;
    titleMemo.set(externalId, title);
    setActed(externalId);
    const settle = (state: Outcome["state"]) =>
      setOutcomes((old) => new Map(old).set(externalId, { state, at: Date.now() }));
    try {
      await start.mutateAsync({ externalId, copyToStorage });
      settle("queued");
    } catch (error) {
      if (hasCode(error, "ALREADY_IMPORTED")) settle("imported");
    }
  }

  const stateOf = (result: LibrivoxSearchResult) =>
    rowState(result, search.dataUpdatedAt, starting, jobs, outcomes.get(result.externalId));
  const nothing = `Nothing on LibriVox matches "${q}".`;
  const actedResult = search.data?.find((r) => r.externalId === acted);
  const actedState = actedResult && stateOf(actedResult);
  const announcement =
    q !== null && search.data?.length === 0 && !search.isFetching
      ? nothing
      : actedResult && actedState && actedState !== "import"
        ? `${WORDS[actedState]}: ${actedResult.title}`
        : "";

  return (
    <section aria-label="Search LibriVox" className="flex flex-col gap-6">
      {/* One live region for the search and all of its rows. */}
      <p role="status" className="sr-only">
        {announcement}
      </p>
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
        <p className="text-body">{nothing}</p>
      ) : (
        <ResultsTable>
          {search.data.map((result) => (
            <ResultRow
              key={result.externalId}
              result={result}
              state={stateOf(result)}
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
