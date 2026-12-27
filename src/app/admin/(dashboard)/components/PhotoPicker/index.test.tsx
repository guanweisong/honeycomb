import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { requireDefined } from "@tests/helpers/require-defined";

import { MediaRecordSchema } from "@/features/media/schemas/media.record.schema";
import type { MediaRecord as MediaEntity } from "@/features/media/types/media.record";

const { toastInfo, selectMediaRef, confirmRef } = vi.hoisted(() => ({
  toastInfo: vi.fn(),
  confirmRef: {
    current:
      undefined as import("@/components/LoadingButton").LoadingButtonProps["onClick"],
  },
  selectMediaRef: {
    current: undefined as
      | ((media: MediaEntity | undefined) => void)
      | undefined,
  },
}));

vi.mock("sonner", () => ({
  toast: { info: toastInfo },
}));

// Capture only the real confirmation callback so retained-callback tests can
// invoke the same handler after unmount. Rendering and click behavior stay real.
vi.mock("@/components/LoadingButton", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/components/LoadingButton")>();
  return {
    ...actual,
    LoadingButton: (
      props: import("@/components/LoadingButton").LoadingButtonProps,
    ) => {
      if (props.children === "确定") confirmRef.current = props.onClick;
      return <actual.LoadingButton {...props} />;
    },
  };
});

let account = "first";
vi.mock("@/app/admin/(dashboard)/providers/use-current-user", () => ({
  useCurrentUser: () => ({ user: { id: account } }),
}));
vi.mock("@/app/admin/(dashboard)/components/MediaPageShell", () => ({
  MediaPageShell: ({
    selection,
  }: {
    selection: import("@/app/admin/(dashboard)/components/MediaPageShell").MediaSelection;
  }) => {
    selectMediaRef.current = selection.setCurrentItem;
    return <div>media-page</div>;
  },
}));
vi.mock("next/dynamic", async () => {
  const { MediaPageShell } =
    await import("@/app/admin/(dashboard)/components/MediaPageShell");
  return { default: () => MediaPageShell };
});

import PhotoPickerModal from "@/app/admin/(dashboard)/components/PhotoPicker";

const mediaFixture = {
  id: "media-1",
  url: "https://example.test/image.jpg",
  key: "image.jpg",
  name: "image.jpg",
  type: "image/jpeg",
  size: 1,
  color: null,
  width: null,
  height: null,
  createdAt: null,
  updatedAt: null,
} satisfies MediaEntity;

describe("PhotoPickerModal", () => {
  let container: HTMLDivElement;
  let root: Root;

  afterEach(async () => {
    if (root) await act(async () => root.unmount());
    container?.remove();
    toastInfo.mockReset();
    account = "first";
    selectMediaRef.current = undefined;
    confirmRef.current = undefined;
  });

  function button(text: string) {
    const dialog = requireDefined(document.querySelector('[role="dialog"]'));
    return requireDefined(
      [...dialog.querySelectorAll("button")].find(
        (item) => item.textContent === text,
      ),
    );
  }

  async function invokeRetainedConfirm(
    callback: NonNullable<typeof confirmRef.current>,
  ) {
    await act(async () =>
      callback({} as import("react").MouseEvent<HTMLButtonElement>),
    );
  }

  async function render(
    handlePhotoPickerOk = vi.fn(),
    handlePhotoPickerCancel = vi.fn(),
  ) {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () =>
      root.render(
        <PhotoPickerModal
          showPhotoPicker
          handlePhotoPickerOk={handlePhotoPickerOk}
          handlePhotoPickerCancel={handlePhotoPickerCancel}
        />,
      ),
    );
    return { handlePhotoPickerOk, handlePhotoPickerCancel };
  }

  it("asks the user to select an image before confirming", async () => {
    await render();

    await act(async () => button("确定").click());

    expect(toastInfo).toHaveBeenCalledWith("请选择图片");
  });

  it("returns the selected media on confirmation", async () => {
    const media = mediaFixture;
    const { handlePhotoPickerOk } = await render();

    await act(async () => requireDefined(selectMediaRef.current)(media));
    await act(async () => button("确定").click());

    expect(handlePhotoPickerOk).toHaveBeenCalledWith(media);
  });

  it("does not reuse a previous selection when the mounted picker is reopened", async () => {
    const confirm = vi.fn();
    await render(confirm);
    const media = mediaFixture;
    await act(async () => requireDefined(selectMediaRef.current)(media));
    const picker = (open: boolean) => (
      <PhotoPickerModal
        showPhotoPicker={open}
        handlePhotoPickerOk={confirm}
        handlePhotoPickerCancel={vi.fn()}
      />
    );
    await act(async () => root.render(picker(false)));
    await act(async () => root.render(picker(true)));
    await act(async () => button("确定").click());
    expect(confirm).not.toHaveBeenCalled();
    expect(toastInfo).toHaveBeenCalledWith("请选择图片");
  });

  it("confirms a selection at most once per open picker", async () => {
    const { handlePhotoPickerOk } = await render();
    await act(async () => requireDefined(selectMediaRef.current)(mediaFixture));
    await act(async () => {
      button("确定").click();
      button("确定").click();
    });
    expect(handlePhotoPickerOk).toHaveBeenCalledTimes(1);
    expect(
      MediaRecordSchema.safeParse(handlePhotoPickerOk.mock.calls[0]?.[0])
        .success,
    ).toBe(true);
  });
  it("ignores a late selection callback from a closed picker", async () => {
    const confirm = vi.fn();
    await render(confirm);
    const staleSelect = requireDefined(selectMediaRef.current);
    const picker = (open: boolean) => (
      <PhotoPickerModal
        showPhotoPicker={open}
        handlePhotoPickerOk={confirm}
        handlePhotoPickerCancel={vi.fn()}
      />
    );
    await act(async () => root.render(picker(false)));
    await act(async () => root.render(picker(true)));
    await act(async () => staleSelect(mediaFixture));
    await act(async () => button("确定").click());
    expect(confirm).not.toHaveBeenCalled();
  });
  it("ignores a retained confirmation callback after its session closes", async () => {
    const confirm = vi.fn();
    await render(confirm);
    await act(async () => requireDefined(selectMediaRef.current)(mediaFixture));
    const staleConfirm = requireDefined(confirmRef.current);
    await act(async () =>
      root.render(
        <PhotoPickerModal
          showPhotoPicker={false}
          handlePhotoPickerOk={confirm}
          handlePhotoPickerCancel={vi.fn()}
        />,
      ),
    );
    await invokeRetainedConfirm(staleConfirm);
    expect(confirm).not.toHaveBeenCalled();
  });

  it("clears selection and invalidates an old confirmation when the account changes", async () => {
    const confirm = vi.fn();
    await render(confirm);
    await act(async () => requireDefined(selectMediaRef.current)(mediaFixture));
    const staleConfirm = requireDefined(confirmRef.current);
    account = "second";
    await act(async () =>
      root.render(
        <PhotoPickerModal
          showPhotoPicker
          handlePhotoPickerOk={confirm}
          handlePhotoPickerCancel={vi.fn()}
        />,
      ),
    );
    await invokeRetainedConfirm(staleConfirm);
    await invokeRetainedConfirm(requireDefined(confirmRef.current));
    expect(confirm).not.toHaveBeenCalled();
    expect(toastInfo).toHaveBeenCalledWith("请选择图片");
  });

  it("forwards cancellation from the sheet", async () => {
    const { handlePhotoPickerCancel } = await render();

    await act(async () => button("取消").click());

    expect(handlePhotoPickerCancel).toHaveBeenCalledTimes(1);
  });
});
