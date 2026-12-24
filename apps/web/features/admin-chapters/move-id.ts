import { arrayMove } from "@dnd-kit/sortable";

/** `ids` with `id` at `toIndex`. The same array comes back when nothing would move. */
export function moveId(ids: string[], id: string, toIndex: number): string[] {
  const from = ids.indexOf(id);
  if (from === -1 || toIndex < 0 || toIndex >= ids.length || from === toIndex) return ids;
  return arrayMove(ids, from, toIndex);
}

/** `ids` in the wanted order. Ids that no longer exist are left out, and ones it does not name come last. */
export function arrange(ids: string[], order: string[]): string[] {
  return [...order.filter((id) => ids.includes(id)), ...ids.filter((id) => !order.includes(id))];
}
