"use client";

import { useRef, type MouseEvent } from "react";

/** Safari pointer clicks do not always focus a button. Only external modal triggers need this. */
export function focusDialogOpener(event: MouseEvent<HTMLElement>) {
  event.currentTarget.focus({ preventScroll: true });
}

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
