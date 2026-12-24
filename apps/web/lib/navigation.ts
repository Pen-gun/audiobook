/** Reloads the document. Wrapped so tests can stub it: jsdom does not implement navigation. */
export function reloadPage(): void {
  window.location.reload();
}

/**
 * Leaves this document with a full page load, dropping every rendered page and all in-memory state.
 * If the browser later restores it from the back/forward cache, it reloads instead of showing old content.
 */
export function leaveTo(path: string): void {
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) reloadPage();
  });
  window.location.assign(path);
}
