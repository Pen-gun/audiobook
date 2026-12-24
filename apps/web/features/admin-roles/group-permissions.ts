/** Keys are plain strings here: the API can know permissions this build does not, and those are kept. */
export type PermissionItem = { key: string; description: string };
export type PermissionGroup = { label: "BOOKS" | "GENRES" | "REVIEWS" | "PEOPLE" | "OTHER"; items: PermissionItem[] };

const GROUPS: { label: PermissionGroup["label"]; prefixes: string[] }[] = [
  { label: "BOOKS", prefixes: ["book"] },
  { label: "GENRES", prefixes: ["genre"] },
  { label: "REVIEWS", prefixes: ["review"] },
  { label: "PEOPLE", prefixes: ["user", "role"] },
];

/**
 * Groups permissions by key prefix, in the order given. Unknown prefixes go under OTHER, and so do `extra` ones
 * whatever their prefix; empty groups are left out.
 */
export function groupPermissions(
  list: readonly PermissionItem[],
  extra: readonly PermissionItem[] = [],
): PermissionGroup[] {
  const prefix = (item: PermissionItem) => item.key.split(":")[0]!;
  const known = new Set(GROUPS.flatMap((g) => g.prefixes));
  return [
    ...GROUPS.map(({ label, prefixes }) => ({ label, items: list.filter((i) => prefixes.includes(prefix(i))) })),
    { label: "OTHER" as const, items: [...list.filter((i) => !known.has(prefix(i))), ...extra] },
  ].filter((group) => group.items.length > 0);
}
