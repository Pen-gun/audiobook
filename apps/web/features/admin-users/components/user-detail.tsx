"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { NotFoundContent } from "@/components/states/not-found-content";
import { SectionError } from "@/components/states/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { hasCode } from "@/features/admin/mutation-helpers";
import { useAdminUser } from "../api/use-admin-user";
import { AccessCard } from "./access-card";
import { RolesCard } from "./roles-card";
import { UserHeader } from "./user-header";

export function UserDetail({ id }: { id: string }) {
  const { data: user, error, refetch } = useAdminUser(id);

  if (hasCode(error, "USER_NOT_FOUND")) return <NotFoundContent />;

  return (
    <>
      <Link
        href="/admin/users"
        className="text-small mb-4 inline-flex items-center gap-1 text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Users
      </Link>
      {user ? (
        <>
          <UserHeader user={user} />
          <div className="flex max-w-2xl flex-col gap-6">
            <RolesCard user={user} />
            <AccessCard user={user} />
          </div>
        </>
      ) : error ? (
        <SectionError message="We couldn't load this user." onRetry={() => void refetch()} />
      ) : (
        <div aria-busy className="flex items-center gap-4">
          <Skeleton className="size-14 rounded-full" />
          <Skeleton className="h-10 w-64" />
        </div>
      )}
    </>
  );
}
