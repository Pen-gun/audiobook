import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { stacked } from "@/features/admin/stacked-table";
import type { AdminUser } from "@/lib/api-types";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { displayName } from "../display-name";
import { UserAvatar } from "./user-avatar";
import { UserStatusBadges } from "./user-status-badges";

const SKELETON_ROWS = 8;

function roleNames(user: AdminUser): string {
  return [...(user.isSuperAdmin ? ["Super admin"] : []), ...user.roles.map((r) => r.name)].join(", ");
}

function UserRow({ user }: { user: AdminUser }) {
  const name = displayName(user);
  const roles = roleNames(user);
  return (
    // The name's link covers the whole row.
    <TableRow className={cn("relative", stacked.inlineRow)}>
      <TableCell className={cn(stacked.cell, stacked.lead)}>
        <div className="flex min-w-0 items-center gap-3">
          <UserAvatar user={user} />
          <div className="min-w-0">
            <Link href={`/admin/users/${user.id}`} className="font-medium break-words after:absolute after:inset-0">
              {name}
            </Link>
            {name === user.email ? null : <p className="break-all text-muted-foreground">{user.email}</p>}
          </div>
        </div>
      </TableCell>
      <TableCell className={cn(stacked.cell, "break-words")}>
        {roles || <span className="text-muted-foreground">None</span>}
      </TableCell>
      <TableCell className={stacked.cell}>
        <UserStatusBadges user={user} variant="list" />
      </TableCell>
      <TableCell className={cn(stacked.cell, "whitespace-nowrap max-md:text-muted-foreground")}>
        {formatDate(user.createdAt)}
      </TableCell>
    </TableRow>
  );
}

export function UsersTable({ users, loading = false }: { users: AdminUser[]; loading?: boolean }) {
  return (
    <Table aria-label="Users" aria-busy={loading || undefined} className={stacked.table}>
      <TableHeader className={stacked.header}>
        <TableRow className="h-10">
          <TableHead>Name</TableHead>
          <TableHead>Roles</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Joined</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody className={stacked.body}>
        {loading
          ? Array.from({ length: SKELETON_ROWS }, (_, i) => (
              <TableRow key={i} className={stacked.inlineRow}>
                <TableCell className={cn(stacked.cell, stacked.lead)}>
                  <Skeleton className="h-9 w-52" />
                </TableCell>
                <TableCell className={stacked.cell}>
                  <Skeleton className="h-4 w-24" />
                </TableCell>
                <TableCell className={stacked.cell}>
                  <Skeleton className="h-6 w-20" />
                </TableCell>
                <TableCell className={stacked.cell}>
                  <Skeleton className="h-4 w-24" />
                </TableCell>
              </TableRow>
            ))
          : users.map((user) => <UserRow key={user.id} user={user} />)}
      </TableBody>
    </Table>
  );
}
