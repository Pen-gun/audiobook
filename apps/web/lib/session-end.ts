let ending = 0;

/**
 * Marks that this tab is ending its session on purpose (sign-out, a ban) and will leave the page itself, so
 * nothing else should react to the user disappearing. Returns the undo, for when the session goes on or the
 * page has been left.
 */
export function beginSessionEnd(): () => void {
  ending += 1;
  let undone = false;
  return () => {
    if (undone) return;
    undone = true;
    ending -= 1;
  };
}

export function isSessionEnding(): boolean {
  return ending > 0;
}
