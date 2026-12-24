import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiError } from "@/lib/api-error";
import type { Me } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";

/**
 * Remembers who is signed in now. The returned check is false once that changed, so a mutation that finishes
 * late does not write the previous user's data, or toast about it, for the next one.
 */
export function trackUser(qc: QueryClient): () => boolean {
  const current = () => qc.getQueryData<Me | null>(qk.me)?.user.id;
  const before = current();
  return () => before === undefined || current() === before;
}

/** The API understood the request and said no: trying the same again will not help. */
export function isRefusal(error: unknown): error is ApiError {
  return error instanceof ApiError && error.status >= 400 && error.status < 500;
}

export function hasCode(error: unknown, code: string): boolean {
  return error instanceof ApiError && error.code === code;
}

/**
 * The message to show for an error. A 400 without a code comes from the API's validator, whose text is a dump
 * of the rule that failed, so it gets plain words instead.
 */
export function errorText(error: ApiError): string {
  if (error.status === 400 && !error.code) return "That couldn't be saved. Check your changes and try again.";
  return error.message;
}

/** For mutations with `meta: { toast: false }`. A ban is left to the global handler, which has its own toast. */
export function toastError(error: unknown): void {
  if (error instanceof ApiError && error.code !== "BANNED") toast.error(errorText(error));
}

/**
 * What a confirm dialog does after a failure. A refusal was already toasted by the hook and the data
 * refetched, so the dialog closes. Anything else (offline, a server error) stays in the dialog for a retry.
 */
export function closeOnRefusal(error: unknown): void {
  if (!isRefusal(error)) throw error;
}

/** Items of every loaded page, each once: offset pages can overlap when rows are added meanwhile. */
export function uniqueById<T extends { id: string }>(pages: readonly { items: readonly T[] }[] | undefined): T[] {
  const seen = new Map<string, T>();
  for (const page of pages ?? []) for (const item of page.items) if (!seen.has(item.id)) seen.set(item.id, item);
  return [...seen.values()];
}
