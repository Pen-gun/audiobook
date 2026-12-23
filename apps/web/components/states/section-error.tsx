import { CircleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";

// Design system §9: inline where the content would be; the rest of the page keeps working.
export function SectionError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 py-6">
      <p className="text-small flex items-center gap-2 text-destructive">
        <CircleAlert className="size-4 shrink-0" aria-hidden />
        {message}
      </p>
      {onRetry ? (
        <Button type="button" variant="secondary" size="md" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}
