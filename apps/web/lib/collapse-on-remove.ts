const DURATION_MS = 200; // --duration-base
const EASING = "cubic-bezier(0.2, 0, 0, 1)"; // --ease-standard

/**
 * A ref for a list or table row: when React removes the row but its list stays, a copy of it fades and closes the
 * gap. The row itself leaves at once, so focus, counts and the cache never wait for the animation.
 */
export function collapseOnRemove(row: HTMLElement | null) {
  if (!row) return;
  return () => {
    // React runs this just before it takes the row out, so it can still be measured.
    const parent = row.parentNode;
    if (!parent || typeof row.animate !== "function") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const next = row.nextSibling;
    const height = row.offsetHeight;
    const isTableRow = getComputedStyle(row).display === "table-row";
    const ghost = row.cloneNode(true) as HTMLElement;

    queueMicrotask(() => {
      // The whole list went (or StrictMode only re-ran the ref): nothing to close.
      if (!parent.isConnected || row.isConnected) return;
      ghost.inert = true;
      ghost.setAttribute("aria-hidden", "true");
      for (const el of [ghost, ...ghost.querySelectorAll("[id]")]) el.removeAttribute("id");
      ghost.style.transform = "";
      ghost.style.transition = "none";
      parent.insertBefore(ghost, next?.parentNode === parent ? next : null);

      const options = { duration: DURATION_MS, easing: EASING, fill: "forwards" } as const;
      if (isTableRow) closeCells(ghost, height, options);
      else {
        ghost.style.overflow = "hidden";
        ghost.style.minHeight = "0";
        ghost.animate(
          [{ height: `${height}px` }, { height: "0px", paddingBlock: "0px", borderBlockWidth: "0px" }],
          options,
        );
      }
      const remove = () => ghost.remove();
      ghost.animate([{ opacity: 1 }, { opacity: 0 }], options).finished.then(remove, remove);
    });
  };
}

/** A table row is never shorter than its cells, so the cells and their contents have to shrink instead. */
function closeCells(row: HTMLElement, height: number, options: KeyframeAnimationOptions) {
  row.style.height = "0";
  for (const cell of row.children) {
    const box = document.createElement("div");
    box.style.overflow = "hidden";
    box.append(...cell.childNodes);
    cell.append(box);
    box.animate([{ height: `${box.offsetHeight}px` }, { height: "0px" }], options);
    cell.animate([{ height: `${height}px` }, { height: "0px", paddingBlock: "0px" }], options);
  }
}
