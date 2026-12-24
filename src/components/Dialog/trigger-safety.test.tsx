import { act, useState } from "react";
import { waitFor } from "@testing-library/react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { Dialog } from ".";

it("preserves the trigger click handler while opening the dialog", async () => {
  const element = document.createElement("div");
  document.body.append(element);
  const root = createRoot(element);
  const click = vi.fn();
  try {
    await act(async () =>
      root.render(
        <Dialog
          trigger={<button onClick={click}>Open</button>}
          title="Dialog"
          description="Details"
        />,
      ),
    );
    await act(async () => element.querySelector("button")?.click());
    expect(click).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
  } finally {
    await act(async () => root.unmount());
    element.remove();
  }
});

it("requires an explicit cancel or successful action for danger confirmations", async () => {
  const element = document.createElement("div");
  document.body.append(element);
  const root = createRoot(element);
  const action = vi
    .fn()
    .mockResolvedValueOnce(false)
    .mockResolvedValueOnce(true);
  try {
    await act(async () =>
      root.render(
        <Dialog
          trigger={<button>Delete</button>}
          type="danger"
          title="Confirm deletion"
          description="This action cannot be undone."
          onOK={action}
        />,
      ),
    );
    await act(async () => element.querySelector("button")?.click());
    const dialog = document.querySelector<HTMLElement>('[role="alertdialog"]');
    expect(dialog).not.toBeNull();
    const cancel = Array.from(dialog!.querySelectorAll("button")).find(
      (button) => button.textContent === "取消",
    );
    expect(document.activeElement).toBe(cancel);
    const confirm = Array.from(dialog!.querySelectorAll("button")).find(
      (button) => button.textContent === "确定",
    );
    await act(async () => confirm?.click());
    expect(action).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[role="alertdialog"]')).toBe(dialog);
    await act(async () => confirm?.click());
    expect(action).toHaveBeenCalledTimes(2);
    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
  } finally {
    await act(async () => root.unmount());
    element.remove();
  }
});

it("returns focus to the actual opener for a controlled alert dialog without a Radix trigger", async () => {
  const element = document.createElement("div");
  document.body.append(element);
  const root = createRoot(element);
  function ControlledDialog() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button onClick={() => setOpen(true)}>Delete article</button>
        <Dialog
          open={open}
          onOpenChange={setOpen}
          type="danger"
          title="Confirm deletion"
          onOK={() => false}
        />
      </>
    );
  }
  try {
    await act(async () => root.render(<ControlledDialog />));
    const opener = element.querySelector("button")!;
    opener.focus();
    await act(async () => opener.click());
    const modal = document.querySelector<HTMLElement>('[role="alertdialog"]')!;
    const cancel = Array.from(modal.querySelectorAll("button")).find(
      (button) => button.textContent === "取消",
    )!;
    expect(document.activeElement).toBe(cancel);
    await act(async () => cancel.click());
    await waitFor(() => expect(document.activeElement).toBe(opener));
  } finally {
    await act(async () => root.unmount());
    element.remove();
  }
});

it("does not start two confirmations before React has rendered the disabled button", async () => {
  const element = document.createElement("div");
  document.body.append(element);
  const root = createRoot(element);
  const pending = Promise.withResolvers<boolean>();
  const action = vi.fn(() => pending.promise);
  try {
    await act(async () =>
      root.render(
        <Dialog
          trigger={<button>Delete</button>}
          title="Confirm"
          type="danger"
          onOK={action}
        />,
      ),
    );
    await act(async () => element.querySelector("button")?.click());
    const modal = document.querySelector<HTMLElement>('[role="alertdialog"]')!;
    const confirm = Array.from(modal.querySelectorAll("button")).find(
      (x) => x.textContent === "确定",
    )!;
    await act(async () => {
      confirm.click();
      confirm.click();
    });
    expect(action).toHaveBeenCalledOnce();
    await act(async () => pending.resolve(false));
    expect(document.querySelector('[role="alertdialog"]')).not.toBeNull();
  } finally {
    await act(async () => root.unmount());
    element.remove();
  }
});
