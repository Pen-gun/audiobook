"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { isRefusal, toastError, trackUser } from "@/features/admin/mutation-helpers";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";
import { displayName } from "../display-name";
import { applyUser } from "./use-admin-user";

/**
 * Ban and unban one user. Needs `user:ban`. A refusal toasts the API's message and rereads the user, since
 * what the page showed was out of date. Other ban failures do not toast: the confirm dialog shows them.
 */
export function useBanUser(id: string) {
  const qc = useQueryClient();
  const refused = () => void qc.invalidateQueries({ queryKey: qk.admin.users.detail(id) });

  const ban = useMutation({
    meta: { toast: false },
    mutationFn: async () => (await unwrap(client.api.admin.users[":id"].ban.$post({ param: { id } }))).user,
    onMutate: () => ({ sameUser: trackUser(qc) }),
    onSuccess: async (user, _vars, { sameUser }) => {
      if (!sameUser()) return;
      await applyUser(qc, user);
      toast(`${displayName(user)} is banned.`);
    },
    onError: (error, _vars, ctx) => {
      if (!ctx?.sameUser() || !isRefusal(error)) return;
      toastError(error);
      refused();
    },
  });

  const unban = useMutation({
    mutationKey: ["admin", "unban", id],
    meta: { toast: false },
    mutationFn: async () => (await unwrap(client.api.admin.users[":id"].unban.$post({ param: { id } }))).user,
    onMutate: () => ({ sameUser: trackUser(qc) }),
    onSuccess: async (user, _vars, { sameUser }) => {
      if (!sameUser()) return;
      await applyUser(qc, user);
      toast(`${displayName(user)} can sign in again.`);
    },
    onError: (error, _vars, ctx) => {
      if (!ctx?.sameUser()) return;
      toastError(error);
      if (isRefusal(error)) refused();
    },
  });

  return { ban, unban };
}
