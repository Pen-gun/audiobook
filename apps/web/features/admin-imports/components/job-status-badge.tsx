import { Loader2 } from "lucide-react";
import { StatusPill } from "@/features/admin/components/status-pill";
import type { ImportJob } from "@/lib/api-types";

export function JobStatusBadge({ status }: { status: ImportJob["status"] }) {
  switch (status) {
    case "QUEUED":
      return <StatusPill tone="neutral">Queued</StatusPill>;
    case "RUNNING":
      return (
        <StatusPill tone="accent" icon={<Loader2 aria-hidden className="size-3 motion-safe:animate-spin" />}>
          Running
        </StatusPill>
      );
    case "DONE":
      return <StatusPill tone="success">Done</StatusPill>;
    case "FAILED":
      return <StatusPill tone="destructive">Failed</StatusPill>;
  }
}
