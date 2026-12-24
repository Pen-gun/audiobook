"use client";

import { useMemo } from "react";
import { uniqueById } from "@/features/admin/mutation-helpers";
import { useImportJobs } from "../api/use-import-jobs";
import { LibrivoxSearch } from "./librivox-search";

export function ImportsView() {
  const list = useImportJobs();
  const jobs = useMemo(() => uniqueById(list.data?.pages), [list.data]);
  return <LibrivoxSearch jobs={jobs} />;
}
