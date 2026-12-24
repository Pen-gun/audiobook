"use client";

import { useMutation, useMutationState, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { hasCode, toastError, trackUser } from "@/features/admin/mutation-helpers";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";
import { prependJob } from "./use-import-jobs";

const START_KEY = ["admin", "imports", "start"];

type StartImport = { externalId: string; copyToStorage: boolean };

export function useStartImport() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: START_KEY,
    meta: { toast: false },
    mutationFn: async (body: StartImport) => (await unwrap(client.api.admin.imports.$post({ json: body }))).job,
    onMutate: () => ({ sameUser: trackUser(qc) }),
    onSuccess: async (job, _body, { sameUser }) => {
      if (!sameUser()) return;
      await prependJob(qc, job);
      toast("Import started.");
    },
    onError: (error, _body, ctx) => {
      if (!ctx?.sameUser()) return;
      if (!hasCode(error, "ALREADY_IMPORTED")) return toastError(error);
      toast("This book is already imported or being imported.");
      void qc.invalidateQueries({ queryKey: qk.admin.imports.list }); // someone else's job may be missing from it
    },
  });
}

const externalIdOf = (variables: unknown) => (variables as StartImport | undefined)?.externalId;

/** The recordings whose start request is on its way, whichever row or search asked for it. */
export function useStartingIds(): string[] {
  return useMutationState({
    filters: { mutationKey: START_KEY, status: "pending" },
    select: (mutation) => externalIdOf(mutation.state.variables) ?? "",
  });
}

/** The same, read at this moment: a second click can come before the next render. */
export function isStarting(qc: QueryClient, externalId: string): boolean {
  return (
    qc.isMutating({ mutationKey: START_KEY, predicate: (m) => externalIdOf(m.state.variables) === externalId }) > 0
  );
}
