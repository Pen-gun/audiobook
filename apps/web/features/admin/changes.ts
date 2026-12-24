/**
 * Unsaved ticks as changes (id or key to on/off) over what the server has, not as a finished list. A list that
 * was read a while ago would give back access that another admin has removed since.
 */
export type Changes = ReadonlyMap<string, boolean>;

export const NO_CHANGES: Changes = new Map();

/** The changes after ticking one box. Going back to what the server has removes the change. */
export function withChange(changes: Changes, id: string, on: boolean, current: ReadonlySet<string>): Changes {
  const next = new Map(changes);
  if (current.has(id) === on) next.delete(id);
  else next.set(id, on);
  return next;
}

export function isOn(changes: Changes, current: ReadonlySet<string>, id: string): boolean {
  return changes.get(id) ?? current.has(id);
}

/** What `current` becomes with the changes made to it. */
export function applyChanges(current: readonly string[], changes: Changes): string[] {
  const has = new Set(current);
  return [
    ...current.filter((id) => changes.get(id) !== false),
    ...[...changes].filter(([id, on]) => on && !has.has(id)).map(([id]) => id),
  ];
}
