import { create } from "zustand";

/**
 * The Play press that is still being resolved (gate, book, progress), shared by every `usePlayBook` in the
 * tab. Each press takes a new id, so the latest one wins and older ones notice they were superseded.
 */
export const usePlayRequest = create<{ id: number; slug: string | null }>(() => ({ id: 0, slug: null }));

/** The press dropped by the latest change of user, until another press or cancellation. */
let droppedByUserChange: number | null = null;

export function beginPlayRequest(slug: string): number {
  droppedByUserChange = null;
  const id = usePlayRequest.getState().id + 1;
  usePlayRequest.setState({ id, slug });
  return id;
}

export const isCurrentPlayRequest = (id: number) => usePlayRequest.getState().id === id;

export function endPlayRequest(id: number): void {
  if (isCurrentPlayRequest(id)) usePlayRequest.setState({ slug: null });
}

/**
 * Whether the press may still open the sign-up or verify dialog: it is the current one, or it is the press
 * that found out the user had changed (their session ended elsewhere) and has to say so.
 */
export const mayOpenGate = (id: number) => isCurrentPlayRequest(id) || droppedByUserChange === id;

/** Drops a pending press: the player closed or went away, or the user changed, before it resolved. */
export function cancelPlayRequest({ userChanged = false } = {}): void {
  const { id, slug } = usePlayRequest.getState();
  droppedByUserChange = userChanged && slug !== null ? id : null;
  usePlayRequest.setState((s) => ({ id: s.id + 1, slug: null }));
}
