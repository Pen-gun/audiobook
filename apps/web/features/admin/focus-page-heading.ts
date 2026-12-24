/**
 * Moves focus to the page's `h1` after the focused row or panel was deleted, so keyboard and screen reader
 * users are not sent back to the top of the document. Waits a tick: a closing dialog sets focus itself first.
 */
export function focusPageHeading(): void {
  setTimeout(() => {
    const heading = document.querySelector<HTMLElement>("h1");
    if (!heading) return;
    heading.tabIndex = -1;
    heading.style.outline = "none"; // a focus target only, never reached with Tab
    heading.focus();
  }, 0);
}
