"use client";

import { useRef } from "react";

/** Radix restores its own Trigger; controlled modals opened externally need their actual opener. */
export function useDialogReturnFocus() {
  const opener = useRef<HTMLElement | null>(null);

  return {
    onOpenAutoFocus() {
      const active = document.activeElement;
      opener.current =
        active instanceof HTMLElement && active !== document.body
          ? active
          : null;
    },
    onCloseAutoFocus(event: Event) {
      const element = opener.current;
      opener.current = null;
      if (
        element?.isConnected &&
        !element.matches(":disabled,[aria-disabled=true]")
      ) {
        event.preventDefault();
        element.focus({ preventScroll: true });
      }
    },
  };
}
