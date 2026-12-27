import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { requireDefined } from "@tests/helpers/require-defined";
import type { LinkRecord } from "@/features/link/types/link.record";
import type { UserRecord } from "@/features/user/types/user.record";
import { EnableStatus } from "@/lib/validation/enable-status";
import { UserLevel } from "@/features/user/types/user.level";
import { UserStatus } from "@/features/user/types/user.status";
import type { AdminListActionOptions } from "@/app/admin/(dashboard)/lib/action-state";
import type { useAdminRecordActions } from "@/app/admin/(dashboard)/lib/use-admin-record-actions";

const mocks = vi.hoisted(() => ({
  link: { create: vi.fn(), update: vi.fn(), destroy: vi.fn() },
  user: { create: vi.fn(), update: vi.fn(), destroy: vi.fn() },
  refetch: vi.fn(),
  invalidate: {
    link: vi.fn(async () => undefined),
    user: vi.fn(async () => undefined),
  },
  selection: vi.fn(),
  success: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: { success: mocks.success, warning: mocks.warning, error: mocks.error },
}));
vi.mock("@/lib/trpc/client/trpc", () => ({
  trpc: {
    useUtils: () => ({
      link: { adminIndex: { invalidate: mocks.invalidate.link } },
      user: { index: { invalidate: mocks.invalidate.user } },
    }),
    link: {
      create: { useMutation: () => ({ mutateAsync: mocks.link.create }) },
      update: { useMutation: () => ({ mutateAsync: mocks.link.update }) },
      destroy: { useMutation: () => ({ mutateAsync: mocks.link.destroy }) },
    },
    user: {
      create: { useMutation: () => ({ mutateAsync: mocks.user.create }) },
      update: { useMutation: () => ({ mutateAsync: mocks.user.update }) },
      destroy: { useMutation: () => ({ mutateAsync: mocks.user.destroy }) },
    },
  },
}));

import { useLinkActions } from "@/app/admin/(dashboard)/link/link-actions";
import { useUserActions } from "@/app/admin/(dashboard)/user/user-actions";

function describeFeedback<Record extends { id: string }, Create, Update>(
  namespace: "link" | "user",
  useActions: (
    options: AdminListActionOptions<Record>,
  ) => ReturnType<typeof useAdminRecordActions<Record, Create, Update>>,
  record: Record,
  values: Create,
  updateValues: Update,
) {
  let actions: ReturnType<typeof useActions> | undefined;
  function Harness() {
    const currentActions = useActions({
      selectedRows: [record],
      onSelectionChange: mocks.selection,
      refetch: mocks.refetch,
    });
    React.useEffect(() => {
      actions = currentActions;
    }, [currentActions]);
    return null;
  }

  describe(`${namespace} public-sync feedback`, () => {
    let container: HTMLDivElement;
    let root: Root;

    beforeEach(async () => {
      vi.resetAllMocks();
      actions = undefined;
      container = document.createElement("div");
      document.body.appendChild(container);
      root = createRoot(container);
      await act(async () => root.render(<Harness />));
    });

    afterEach(async () => {
      await act(async () => root.unmount());
      container.remove();
    });

    describe.each(["create", "update", "destroy"] as const)(
      "%s",
      (operation) => {
        it.each([
          { publicSync: "completed", refreshFails: false },
          { publicSync: "degraded", refreshFails: false },
          { publicSync: "completed", refreshFails: true },
          { publicSync: "degraded", refreshFails: true },
        ])(
          "keeps committed $publicSync writes successful (refresh rejects: $refreshFails)",
          async ({ publicSync, refreshFails }) => {
            mocks[namespace][operation].mockResolvedValue({
              ...record,
              success: true,
              publicSync,
            });
            if (refreshFails)
              mocks.refetch.mockRejectedValue(new Error("refresh failed"));

            if (operation === "create") {
              await act(async () => requireDefined(actions).handleAddNew());
              await act(async () =>
                requireDefined(actions).handleCreate(values),
              );
            } else if (operation === "update") {
              await act(async () =>
                requireDefined(actions).handleEditItem(record),
              );
              await act(async () =>
                requireDefined(actions).handleUpdate(updateValues),
              );
            } else {
              await act(async () =>
                requireDefined(actions).handleDeleteBatch(),
              );
              expect(mocks.selection).toHaveBeenCalledExactlyOnceWith([]);
            }

            expect(mocks[namespace][operation]).toHaveBeenCalledOnce();
            const other = namespace === "link" ? "user" : "link";
            for (const mock of Object.values(mocks[other]))
              expect(mock).not.toHaveBeenCalled();
            expect(mocks.invalidate[namespace]).toHaveBeenCalledExactlyOnceWith(
              undefined,
              { refetchType: "none" },
            );
            expect(mocks.invalidate[other]).not.toHaveBeenCalled();
            expect(mocks.refetch).toHaveBeenCalledOnce();
            expect(requireDefined(actions).dialogState.open).toBe(false);
            expect(mocks.error).not.toHaveBeenCalled();
            expect(mocks.warning.mock.calls).toEqual([
              ...(publicSync === "degraded"
                ? [["已保存，公开内容同步未完成，请稍后检查公开页面"]]
                : []),
              ...(refreshFails
                ? [["操作已完成，列表待刷新，请勿重复提交"]]
                : []),
            ]);
            if (publicSync === "degraded") {
              expect(mocks.success).not.toHaveBeenCalled();
            } else {
              expect(mocks.success).toHaveBeenCalledExactlyOnceWith(
                operation === "create"
                  ? "添加成功"
                  : operation === "update"
                    ? "更新成功"
                    : "删除成功",
              );
            }
          },
        );
      },
    );
  });
}

const linkRecord: LinkRecord = {
  id: "507f1f77bcf86cd799439011",
  name: "OpenAI",
  url: "https://openai.com",
  logo: "https://openai.com/logo.png",
  description: null,
  status: EnableStatus.ENABLE,
  createdAt: null,
  updatedAt: null,
};
const linkValues = {
  name: "OpenAI",
  url: "https://openai.com",
  logo: "https://openai.com/logo.png",
};
describeFeedback("link", useLinkActions, linkRecord, linkValues, {
  id: linkRecord.id,
  name: "Updated",
});

const userRecord: UserRecord = {
  id: "507f1f77bcf86cd799439011",
  name: "Editor",
  email: "editor@example.test",
  level: UserLevel.EDITOR,
  status: UserStatus.ENABLE,
  createdAt: null,
  updatedAt: null,
};
const userValues = {
  name: "Editor",
  email: "editor@example.test",
  password: "test-password",
};
describeFeedback("user", useUserActions, userRecord, userValues, {
  id: userRecord.id,
  name: "Updated",
});
