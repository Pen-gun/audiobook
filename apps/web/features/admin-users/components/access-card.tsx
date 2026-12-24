"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { useMe } from "@/features/access-control/api/use-me";
import { Can } from "@/features/access-control/components/can";
import { AdminCard } from "@/features/admin/components/admin-card";
import { closeOnRefusal } from "@/features/admin/mutation-helpers";
import type { AdminUser } from "@/lib/api-types";
import { useBanUser } from "../api/use-ban-user";
import { displayName } from "../display-name";

function AccessControls({ user }: { user: AdminUser }) {
  const qc = useQueryClient();
  const me = useMe();
  const { ban, unban } = useBanUser(user.id);
  const [confirming, setConfirming] = useState(false);
  const name = displayName(user);
  const banned = user.bannedAt !== null;

  // The API refuses these two bans. Unbanning is always allowed, so a banned one still gets the button.
  const refusal = banned
    ? null
    : me.data?.user.id === user.id
      ? "You can't ban yourself."
      : user.isSuperAdmin
        ? "Super admins can't be banned."
        : null;

  function onClick() {
    if (!banned) return setConfirming(true);
    // Checked on the cache, not on `isPending`: a second click can come before the next render.
    if (qc.isMutating({ mutationKey: ["admin", "unban", user.id] }) === 0) unban.mutate();
  }

  return (
    <>
      <p className="text-body">
        {refusal ??
          (banned
            ? `${name} can't sign in.`
            : "Banning signs them out everywhere and blocks sign-in until you unban them.")}
      </p>
      {refusal ? null : (
        // One button for both, so focus stays on it when the dialog closes.
        <Button
          variant={banned ? "secondary" : "destructive"}
          className="w-full md:w-auto md:self-start"
          loading={unban.isPending}
          onClick={onClick}
        >
          {banned ? "Unban user" : "Ban user"}
        </Button>
      )}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Ban ${name}?`}
        body="They'll be signed out now and can't sign in again until you unban them."
        confirmLabel="Ban user"
        destructive
        onConfirm={() => ban.mutateAsync().then(() => {}, closeOnRefusal)}
      />
    </>
  );
}

/** Ban and unban. Only for people with `user:ban`. */
export function AccessCard({ user }: { user: AdminUser }) {
  return (
    <Can perm="user:ban">
      <AdminCard title="Access">
        <AccessControls user={user} />
      </AdminCard>
    </Can>
  );
}
