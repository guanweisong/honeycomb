import { act } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { TagRecord } from "@/features/tag/types/tag.record";
import { requireDefined } from "@tests/helpers/require-defined";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
  destroy: vi.fn(),
  refetch: vi.fn(),
  invalidate: vi.fn(async () => undefined),
  success: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
  formSubmit: undefined as
    | ((values: Record<string, unknown>) => Promise<void>)
    | undefined,
}));

vi.mock("sonner", () => ({
  toast: { success: mocks.success, warning: mocks.warning, error: mocks.error },
}));
vi.mock("@/lib/trpc/client/trpc", () => ({
  trpc: {
    useUtils: () => ({ tag: { index: { invalidate: mocks.invalidate } } }),
    tag: {
      create: { useMutation: () => ({ mutateAsync: mocks.create }) },
      update: { useMutation: () => ({ mutateAsync: mocks.update }) },
      destroy: { useMutation: () => ({ mutateAsync: mocks.destroy }) },
    },
  },
}));
vi.mock("@/components/Dialog", () => ({
  Dialog: ({
    open,
    title,
    children,
    onOpenChange,
  }: {
    open: boolean;
    title: string;
    children: React.ReactNode;
    onOpenChange: (open: boolean) => void;
  }) =>
    open ? (
      <div role="dialog" aria-label={title}>
        <button onClick={() => onOpenChange(false)}>关闭</button>
        {children}
      </div>
    ) : null,
}));
vi.mock("@/components/DynamicForm", () => ({
  DynamicForm: ({
    onSubmit,
  }: {
    onSubmit: (values: Record<string, unknown>) => Promise<void>;
  }) => {
    mocks.formSubmit = onSubmit;
    return <div>dynamic-form</div>;
  },
}));

import TagFormDialog from ".";
import {
  submitTagUpdate,
  useTagActions,
} from "@/app/admin/(dashboard)/tag/tag-actions";

const record = {
  id: "507f1f77bcf86cd799439011",
  name: { zh: "旧标签", en: "Old" },
  createdAt: null,
  updatedAt: null,
} satisfies TagRecord;
const values = { name: { zh: "新标签", en: "New" } };

// Exercise the real shared action Hook and form delegation, as the page does.
function Harness() {
  const actions = useTagActions({
    selectedRows: [],
    onSelectionChange: () => {},
    refetch: mocks.refetch,
  });
  return (
    <>
      <button onClick={actions.handleAddNew}>新增</button>
      <button onClick={() => actions.handleEditItem(record)}>编辑</button>
      <TagFormDialog
        state={actions.dialogState}
        onOpenChange={actions.handleDialogOpenChange}
        onCreate={actions.handleCreate}
        onUpdate={actions.handleUpdate}
      />
    </>
  );
}

function open(mode: "create" | "update") {
  fireEvent.click(
    screen.getByRole("button", { name: mode === "create" ? "新增" : "编辑" }),
  );
}

async function submit(input: Record<string, unknown> = values) {
  await act(async () => requireDefined(mocks.formSubmit)(input));
}

describe("tag actions and form dialog", () => {
  beforeEach(() => {
    for (const mock of [
      mocks.create,
      mocks.update,
      mocks.destroy,
      mocks.refetch,
      mocks.invalidate,
      mocks.success,
      mocks.warning,
      mocks.error,
    ])
      mock.mockReset();
    mocks.create.mockResolvedValue(undefined);
    mocks.update.mockResolvedValue(undefined);
    mocks.formSubmit = undefined;
  });
  afterEach(cleanup);

  it.each(
    ["write", "refresh"].flatMap((phase) =>
      ["reopen", "switch", "unmount"].map((change) => ({ phase, change })),
    ),
  )(
    "does not close a new session after old $phase completes ($change)",
    async ({ phase, change }) => {
      let finish!: () => void;
      const pending = new Promise<void>((resolve) => {
        finish = resolve;
      });
      if (phase === "write") mocks.create.mockReturnValueOnce(pending);
      else mocks.refetch.mockReturnValueOnce(pending);
      const view = render(<Harness />);
      open("create");
      let saving!: Promise<void>;
      await act(async () => {
        saving = requireDefined(mocks.formSubmit)(values);
      });
      if (change === "unmount") view.unmount();
      else if (change === "switch") open("update");
      else {
        fireEvent.click(screen.getByRole("button", { name: "关闭" }));
        open("create");
      }
      await act(async () => {
        finish();
        await saving;
      });
      if (change === "unmount") expect(screen.queryByRole("dialog")).toBeNull();
      else
        expect(
          screen.getByRole("dialog", {
            name: change === "switch" ? "修改标签" : "新增标签",
          }),
        ).toBeTruthy();
      expect(mocks.create).toHaveBeenCalledOnce();
      expect(mocks.refetch).toHaveBeenCalledOnce();
    },
  );

  describe.each(["create", "update"] as const)(
    "public-sync feedback for %s",
    (mode) => {
      it.each([
        { publicSync: "completed", refreshFails: false },
        { publicSync: "degraded", refreshFails: false },
        { publicSync: "completed", refreshFails: true },
        { publicSync: "degraded", refreshFails: true },
      ])(
        "closes a committed $publicSync write (refresh rejects: $refreshFails)",
        async ({ publicSync, refreshFails }) => {
          const mutation = mocks[mode];
          mutation.mockResolvedValue({ id: record.id, publicSync });
          if (refreshFails)
            mocks.refetch.mockRejectedValue(new Error("refresh failed"));
          render(<Harness />);
          open(mode);
          await submit();
          expect(mutation).toHaveBeenCalledOnce();
          expect(mocks.invalidate).toHaveBeenCalledExactlyOnceWith(undefined, {
            refetchType: "none",
          });
          expect(mocks.refetch).toHaveBeenCalledOnce();
          expect(screen.queryByRole("dialog")).toBeNull();
          expect(mocks.error).not.toHaveBeenCalled();
          expect(mocks.warning.mock.calls).toEqual([
            ...(publicSync === "degraded"
              ? [["已保存，公开内容同步未完成，请稍后检查公开页面"]]
              : []),
            ...(refreshFails ? [["操作已完成，列表待刷新，请勿重复提交"]] : []),
          ]);
          if (publicSync === "degraded") {
            expect(mocks.success).not.toHaveBeenCalled();
          } else {
            expect(mocks.success).toHaveBeenCalledExactlyOnceWith(
              mode === "create" ? "添加成功" : "更新成功",
            );
          }
        },
      );
    },
  );

  it("creates a tag and closes after success", async () => {
    render(<Harness />);
    open("create");
    await submit();
    expect(mocks.create).toHaveBeenCalledWith(values);
    expect(mocks.refetch).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(mocks.success).toHaveBeenCalledWith("添加成功");
  });

  it("updates only the selected tag, never a submitted id", async () => {
    render(<Harness />);
    open("update");
    await submit({ ...values, id: "forged-id" });
    expect(mocks.update).toHaveBeenCalledWith({ ...values, id: record.id });
    expect(mocks.success).toHaveBeenCalledWith("更新成功");
  });

  it("rejects an update when the tag record is missing", async () => {
    await expect(
      submitTagUpdate({
        record: undefined,
        values: { ...values, id: "forged-id" },
        update: mocks.update,
        refetch: mocks.refetch,
        notifySuccess: mocks.success,
        notifyWarning: mocks.warning,
        notifyError: mocks.error,
      }),
    ).resolves.toBe("missing-target");
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.refetch).not.toHaveBeenCalled();
    expect(mocks.error).toHaveBeenCalledWith("标签不存在，无法更新");
  });

  it("reports a failed create without closing the dialog", async () => {
    mocks.create.mockRejectedValueOnce(new Error("network error"));
    render(<Harness />);
    open("create");
    await submit();
    expect(mocks.invalidate).not.toHaveBeenCalled();
    expect(mocks.refetch).not.toHaveBeenCalled();
    expect(mocks.error).toHaveBeenCalledWith(
      "操作结果暂时无法确认，请先核对列表，不要直接重复提交",
    );
    expect(screen.getByRole("dialog")).toBeTruthy();
  });
});
