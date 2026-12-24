import { Skeleton } from "@/components/ui/skeleton";
import type { AdminRole } from "@/lib/api-types";
import { formatCount } from "@/lib/format";
import { cn } from "@/lib/utils";

const count = (n: number, one: string, many: string) => `${formatCount(n)} ${n === 1 ? one : many}`;

export function RoleList({
  roles,
  selectedId,
  onSelect,
}: {
  roles: AdminRole[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <ul className="flex flex-col gap-1 rounded-lg border bg-card p-2">
      {roles.map((role) => {
        const selected = role.id === selectedId;
        return (
          <li key={role.id}>
            <button
              type="button"
              data-role-id={role.id}
              aria-current={selected || undefined}
              onClick={() => onSelect(role.id)}
              className={cn(
                "relative flex w-full flex-col gap-0.5 rounded-sm px-3 py-2 text-left hover:bg-muted",
                selected &&
                  "bg-accent text-accent-foreground before:absolute before:inset-y-0 before:left-0 before:w-0.5 before:bg-primary",
              )}
            >
              <span className="flex w-full items-baseline justify-between gap-2">
                <span className="text-body min-w-0 font-medium break-words">{role.name}</span>
                {role.isSystem ? (
                  <span className={cn("text-small shrink-0", !selected && "text-muted-foreground")}>Built-in</span>
                ) : null}
              </span>
              <span className={cn("text-small", !selected && "text-muted-foreground")}>
                {count(role.permissionKeys.length, "permission", "permissions")} ·{" "}
                {count(role.userCount, "person", "people")}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function RoleListSkeleton() {
  return (
    <div aria-busy className="flex flex-col gap-3 rounded-lg border bg-card p-4">
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="h-12" />
      ))}
    </div>
  );
}
