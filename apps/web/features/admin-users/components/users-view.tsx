"use client";

import { useQueryState } from "nuqs";
import { useMemo } from "react";
import { SectionError } from "@/components/states/section-error";
import { Button } from "@/components/ui/button";
import { LoadMoreButton } from "@/features/admin/components/load-more-button";
import { uniqueById } from "@/features/admin/mutation-helpers";
import { clean } from "@/features/search/browse-query";
import { cn } from "@/lib/utils";
import { useAdminUsers } from "../api/use-admin-users";
import { UserSearch } from "./user-search";
import { UsersTable } from "./users-table";

export function UsersView() {
  const [raw, setQ] = useQueryState("q", { history: "replace" });
  const q = clean(raw);
  const list = useAdminUsers(q);
  const users = useMemo(() => uniqueById(list.data?.pages), [list.data]);
  // The previous search's rows stay, dimmed, while the next one loads.
  const stale = list.isPlaceholderData;
  const loading = list.isPending || (stale && users.length === 0);

  const none = q ? `No users match "${q}".` : "No users yet.";
  // Empty while a search loads, so the same outcome is announced again afterwards.
  const status =
    loading || stale || !list.data
      ? ""
      : users.length === 0
        ? none
        : `${users.length} ${users.length === 1 ? "user" : "users"} shown`;

  return (
    <>
      <UserSearch q={q} setQ={setQ} />
      <p role="status" className="sr-only">
        {status}
      </p>
      <div className={cn("mt-6 transition-opacity duration-base ease-standard", stale && "opacity-50")}>
        {list.isError && !list.data ? (
          <SectionError message="We couldn't load users." onRetry={() => void list.refetch()} />
        ) : !loading && users.length === 0 ? (
          <div className="flex flex-col items-start gap-3 py-6">
            <p className="text-body">{none}</p>
            {q ? (
              <Button variant="secondary" onClick={() => void setQ(null)}>
                Clear search
              </Button>
            ) : null}
          </div>
        ) : (
          <>
            <UsersTable users={users} loading={loading} />
            {stale || loading ? null : <LoadMoreButton query={list} />}
          </>
        )}
      </div>
    </>
  );
}
