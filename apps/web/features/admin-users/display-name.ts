/** Accounts made with Google can have no name: the email stands in for it. */
export function displayName(user: { name: string; email: string }): string {
  return user.name.trim() || user.email;
}
