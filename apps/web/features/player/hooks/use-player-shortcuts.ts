"use client";

import { useEventListener } from "usehooks-ts";
import { SKIP_BACK, SKIP_FWD } from "../constants";
import { usePlayer } from "../store";

const TEXT_FIELD = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';
// Controls that handle these keys themselves (sliders, menus) or activate on Space (buttons, links).
const OWN_KEYS = '[role="slider"], [role="menu"], [role="menuitemradio"], [role="listbox"]';
const ACTIVATES_ON_SPACE = 'button, a[href], [role="button"]';

/**
 * Radix dialogs and sheets do not render aria-modal, so look for an open one. The player's own
 * expanded view is marked `data-player-surface` and does not block shortcuts.
 */
function modalOpen(): boolean {
  const open = document.querySelectorAll('[role="dialog"][data-state="open"], [role="dialog"][aria-modal="true"]');
  return Array.from(open).some((el) => !el.hasAttribute("data-player-surface"));
}

/** Global keyboard shortcuts: Space, arrows, Shift+arrows, `[` and `]`. */
export function usePlayerShortcuts(): void {
  useEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    const player = usePlayer.getState();
    if (!player.book || player.status === "idle") return;
    const target = e.target instanceof Element ? e.target : null;
    if (target?.closest(TEXT_FIELD) || target?.closest(OWN_KEYS)) return;
    if (modalOpen()) return;

    switch (e.key) {
      case " ":
        if (target?.closest(ACTIVATES_ON_SPACE)) return;
        if (!e.repeat) player.toggle();
        break;
      case "ArrowLeft":
        if (e.shiftKey) player.prevChapter();
        else player.skip(-SKIP_BACK);
        break;
      case "ArrowRight":
        if (e.shiftKey) player.nextChapter();
        else player.skip(SKIP_FWD);
        break;
      case "[":
        player.stepRate(-1);
        break;
      case "]":
        player.stepRate(1);
        break;
      default:
        return;
    }
    e.preventDefault();
  });
}
