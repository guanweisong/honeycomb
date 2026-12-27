import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { waitFor, within } from "@testing-library/react";
import { focusDialogOpener } from "@/lib/hooks/use-dialog-return-focus";
import { requireDefined } from "@tests/helpers/require-defined";
import PhotoPicker from "@/app/admin/(dashboard)/components/PhotoPicker/index";
vi.mock("@/app/admin/(dashboard)/providers/use-current-user", () => ({
  useCurrentUser: () => ({ user: { id: "owner" } }),
}));
vi.mock("@/app/admin/(dashboard)/components/MediaPageShell", () => ({
  MediaPageShell: () => <button>选择媒体</button>,
}));
it("uses a viewport-bounded real sheet with reachable selection and cancel controls", async () => {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const cancel = vi.fn();
  try {
    await act(async () =>
      root.render(
        <PhotoPicker
          showPhotoPicker
          handlePhotoPickerOk={vi.fn()}
          handlePhotoPickerCancel={cancel}
        />,
      ),
    );
    const panel = document.body.querySelector<HTMLElement>('[role="dialog"]');
    expect(panel?.className).toContain("w-full");
    const picker = within(requireDefined(panel));
    expect(picker.getByRole("heading", { name: "选择图片" })).not.toBeNull();
    const footer = requireDefined(
      panel?.querySelector<HTMLElement>('[data-slot="sheet-footer"]'),
    );
    expect(within(footer).getByRole("button", { name: "确定" })).not.toBeNull();
    expect(panel?.className).toContain("sm:max-w-[1000px]");
    expect(panel?.className).not.toContain("min-w-[1000px]");
    const select = [...document.body.querySelectorAll("button")].find(
      (button) => button.textContent === "选择媒体",
    );
    await act(async () => select?.focus());
    expect(document.activeElement).toBe(select);
    await act(async () =>
      [...document.body.querySelectorAll("button")]
        .find((button) => button.textContent === "取消")
        ?.click(),
    );
    expect(cancel).toHaveBeenCalledOnce();
  } finally {
    await act(async () => root.unmount());
    container.remove();
  }
});

// The caller opens a controlled Sheet without SheetTrigger. Cancelling must
// still restore focus to that actual opener, including Safari pointer clicks.
it("returns focus to the media picker opener after cancel", async () => {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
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
        <PhotoPicker
          showPhotoPicker={open}
          handlePhotoPickerOk={vi.fn()}
          handlePhotoPickerCancel={() => setOpen(false)}
        />
      </>
    );
  }
  try {
    await act(async () => root.render(<Example />));
    const opener = within(container).getByRole("button", {
      name: "Open media",
    });
    expect(document.activeElement).not.toBe(opener);
    await act(async () => opener.click());
    const panel = requireDefined(
      document.querySelector<HTMLElement>('[role="dialog"]'),
    );
    expect(panel.hasAttribute("aria-describedby")).toBe(false);
    await act(async () =>
      within(panel).getByRole("button", { name: "取消" }).click(),
    );
    await waitFor(() => expect(document.activeElement).toBe(opener));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  } finally {
    await act(async () => root.unmount());
    container.remove();
  }
});
