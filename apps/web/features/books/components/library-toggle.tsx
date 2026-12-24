"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Check, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/features/access-control/api/use-me";
import { useRequireListener } from "@/features/auth/hooks/use-gate";
import { useSaved } from "@/features/library/api/use-saved";
import { useToggleSaved } from "@/features/library/api/use-toggle-saved";
import { qk } from "@/lib/query-keys";

/** Add to library / In your library. Signed out, it opens the sign-up gate. */
export function LibraryToggle({ bookId }: { bookId: string }) {
  const queryClient = useQueryClient();
  const me = useMe();
  const signedIn = !!me.data;
  const saved = useSaved(bookId, signedIn);
  const toggle = useToggleSaved(bookId);
  const requireListener = useRequireListener();

  // Nothing to show until we know who is looking and, for a listener, whether the book is saved.
  if (me.isPending || (signedIn && saved.isPending)) {
    return <Skeleton aria-hidden className="h-10 w-44 rounded-md" />;
  }

  const isSaved = signedIn && saved.data?.saved === true;

  async function press() {
    if (!(await requireListener("save"))) return;
    // Read the cache, not the render: a second click lands before React has re-rendered.
    const current = queryClient.getQueryData<{ saved: boolean }>(qk.library.saved(bookId))?.saved === true;
    toggle.mutate(!current);
  }

  return (
    <Button
      type="button"
      variant="secondary"
      size="lg"
      aria-pressed={isSaved}
      className="w-full md:w-auto"
      onClick={() => void press()}
    >
      {isSaved ? <Check aria-hidden /> : <Plus aria-hidden />}
      {isSaved ? "In your library" : "Add to library"}
    </Button>
  );
}
