import { useRef } from "react";

/**
 * Props for a SheetContent that the store opens. It has no Radix trigger, so Radix cannot give the focus back to
 * the button that opened it.
 */
export function useReturnFocus() {
  const opener = useRef<Element | null>(null);
  return {
    // Runs before the focus moves into the sheet.
    onOpenAutoFocus: () => {
      opener.current = document.activeElement;
    },
    onCloseAutoFocus: (event: Event) => {
      event.preventDefault();
      if (opener.current instanceof HTMLElement) opener.current.focus();
    },
  };
}
