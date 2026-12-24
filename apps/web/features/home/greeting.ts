/** The first word of a display name, or "" when there is none. */
export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? "";
}
