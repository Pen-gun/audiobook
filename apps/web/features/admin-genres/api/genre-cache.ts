import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { hasCode, toastError } from "@/features/admin/mutation-helpers";
import { ApiError } from "@/lib/api-error";
import type { Genre } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";

const GENRES = ["genres"]; // both `all` variants

/**
 * Changes the full genre list after a write, then refreshes everything that shows genres. A list request that
 * started before the write is cancelled first: its older answer would land on top.
 */
export async function writeGenres(qc: QueryClient, change: (genres: Genre[]) => Genre[]): Promise<void> {
  await qc.cancelQueries({ queryKey: GENRES });
  qc.setQueryData<Genre[]>(qk.genres(true), (old) => old && change(old));
  void qc.invalidateQueries({ queryKey: GENRES });
  void qc.invalidateQueries({ queryKey: qk.home });
  void qc.invalidateQueries({ queryKey: ["books"] });
}

/** The message for a refused name, shown under the field. Null when the failure is not about the name. */
export function nameError(error: unknown): string | null {
  if (hasCode(error, "GENRE_EXISTS")) return "A genre with this name already exists.";
  if (error instanceof ApiError && error.status === 400 && error.message === "Invalid genre name") {
    return "Use at least one letter or number.";
  }
  return null;
}

/** Toasts a failed write, and rereads the list when the genre was already gone. */
export function genreWriteFailed(qc: QueryClient, error: unknown): void {
  if (hasCode(error, "GENRE_NOT_FOUND")) {
    toast.error("This genre was deleted elsewhere.");
    void qc.invalidateQueries({ queryKey: GENRES });
  } else {
    toastError(error);
  }
}
