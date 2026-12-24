import { create } from "zustand";

/**
 * The Play press that is still being resolved (gate, book, progress), shared by every `usePlayBook` in the
 * tab. Each press takes a new id, so the latest one wins and older ones notice they were superseded.
 */
export const usePlayRequest = create<{ id: number; slug: string | null }>(() => ({ id: 0, slug: null }));

export function beginPlayRequest(slug: string): number {
  const id = usePlayRequest.getState().id + 1;
  usePlayRequest.setState({ id, slug });
  return id;
}

export const isCurrentPlayRequest = (id: number) => usePlayRequest.getState().id === id;

export function endPlayRequest(id: number): void {
  if (isCurrentPlayRequest(id)) usePlayRequest.setState({ slug: null });
}

/** Drops a pending press: the player was closed or the user changed before it resolved. */
export function cancelPlayRequest(): void {
  usePlayRequest.setState((s) => ({ id: s.id + 1, slug: null }));
}
