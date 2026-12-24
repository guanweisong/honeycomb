import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { waitFor } from "@testing-library/react";
import { expect, it } from "vitest";
import { Sheet } from ".";
import { focusDialogOpener } from "@/lib/hooks/use-dialog-return-focus";

it("returns focus to the opener when the controlled media sheet is cancelled", async () => {
  const element = document.createElement("div");
  document.body.append(element);
  const root = createRoot(element);
  function Example() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button
          onClickCapture={focusDialogOpener}
          onClick={() => setOpen(true)}
        >
          Open media
        </button>
        {open && (
          <Sheet
            open
            onOpenChange={setOpen}
            title="Select image"
            showFooter
            onConfirm={() => {}}
          />
        )}
      </>
    );
  }
  try {
    await act(async () => root.render(<Example />));
    const opener = element.querySelector("button")!;
    expect(document.activeElement).not.toBe(opener);
    await act(async () => opener.click());
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialog).not.toBeNull();
    expect(dialog.hasAttribute("aria-describedby")).toBe(false);
    const cancel = Array.from(dialog.querySelectorAll("button")).find(
      (button) => button.textContent === "取消",
    )!;
    await act(async () => cancel.click());
    await waitFor(() => expect(document.activeElement).toBe(opener));
  } finally {
    await act(async () => root.unmount());
    element.remove();
  }
});
