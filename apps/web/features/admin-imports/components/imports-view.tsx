"use client";

import { useMemo } from "react";
import { usePermissions } from "@/features/access-control/api/use-permissions";
import { uniqueById } from "@/features/admin/mutation-helpers";
import { ADMIN_SECTIONS, canSeeSection } from "@/features/admin/sections";
import { useImportJobs } from "../api/use-import-jobs";
import { useJobTransitions } from "../hooks/use-job-transitions";
import { LibrivoxSearch } from "./librivox-search";
import { RecentImports } from "./recent-imports";

const BOOKS = ADMIN_SECTIONS.find((s) => s.key === "books")!;

export function ImportsView() {
  const list = useImportJobs();
  const jobs = useMemo(() => list.data && uniqueById(list.data.pages), [list.data]);
  const { isSuperAdmin, permissions } = usePermissions();
  // `book:import` alone does not open the book editor.
  const canOpenBooks = canSeeSection(BOOKS, { isSuperAdmin, permissions });
  useJobTransitions(jobs, canOpenBooks);

  return (
    <div className="flex flex-col gap-10">
      <LibrivoxSearch jobs={jobs ?? []} />
      <RecentImports list={list} jobs={jobs ?? []} canOpenBooks={canOpenBooks} />
    </div>
  );
}
