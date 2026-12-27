import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { requireDefined } from "@tests/helpers/require-defined";

const mocks = vi.hoisted(() => ({
  saveAll: vi.fn(),
  refetch: vi.fn(),
  success: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: { success: mocks.success, warning: mocks.warning, error: mocks.error },
}));
vi.mock("@/lib/trpc/client/trpc", () => ({
  trpc: {
    menu: { saveAll: { useMutation: () => ({ mutateAsync: mocks.saveAll }) } },
  },
}));

import { MenuType } from "@/features/menu/types/menu.type";
import { useMenuActions } from "@/app/admin/(dashboard)/menu/menu-actions";

let submit: (() => Promise<void>) | undefined;
function Harness() {
  const actions = useMenuActions(mocks.refetch);
  React.useEffect(() => {
    submit = () =>
      actions.submit(
        [
          {
            id: "111111111111111111111111",
            type: MenuType.CUSTOM,
            power: 0,
            parent: null,
            createdAt: null,
            updatedAt: null,
          },
        ],
        0,
        () => {},
      );
  }, [actions]);
  return null;
}

describe("Menu public-sync feedback", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(async () => {
    for (const mock of Object.values(mocks)) mock.mockReset();
    submit = undefined;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => root.render(<Harness />));
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it("waits for refresh without treating its rejection as a failed write", async () => {
    mocks.saveAll.mockResolvedValue({
      count: 1,
      version: 1,
      publicSync: "completed",
    });
    let rejectRefresh: ((reason: Error) => void) | undefined;
    mocks.refetch.mockImplementation(
      () =>
        new Promise<void>((_resolve, reject) => {
          rejectRefresh = reject;
        }),
    );
    const settled = vi.fn();
    const submission = requireDefined(submit)().then((state) => {
      settled(state);
      return state;
    });

    await Promise.resolve();
    await Promise.resolve();
    try {
      expect(mocks.refetch).toHaveBeenCalledOnce();
      expect(settled).not.toHaveBeenCalled();
    } finally {
      requireDefined(rejectRefresh)(new Error("refresh failed"));
      await expect(submission).resolves.toBeUndefined();
    }
    expect(mocks.error).not.toHaveBeenCalled();
  });

  it.each([
    { publicSync: "completed", refresh: "success" },
    { publicSync: "degraded", refresh: "success" },
    { publicSync: "completed", refresh: "resolved error" },
    { publicSync: "degraded", refresh: "resolved error" },
    { publicSync: "completed", refresh: "rejection" },
    { publicSync: "degraded", refresh: "rejection" },
  ])(
    "keeps committed $publicSync writes successful (refresh: $refresh)",
    async ({ publicSync, refresh }) => {
      mocks.saveAll.mockResolvedValue({ count: 1, version: 1, publicSync });
      if (refresh === "rejection")
        mocks.refetch.mockRejectedValue(new Error("refresh failed"));
      else
        mocks.refetch.mockResolvedValue({ isSuccess: refresh === "success" });

      await act(async () => {
        await expect(requireDefined(submit)()).resolves.toBeUndefined();
      });

      expect(mocks.saveAll).toHaveBeenCalledExactlyOnceWith({
        expectedVersion: 0,
        items: [
          { id: "111111111111111111111111", type: MenuType.CUSTOM, power: 0 },
        ],
      });
      expect(mocks.refetch).toHaveBeenCalledOnce();
      expect(mocks.error).not.toHaveBeenCalled();
      const warnings = [
        ...(refresh !== "success" ? ["已保存，菜单待刷新，请勿重复提交"] : []),
        ...(publicSync === "degraded"
          ? ["已保存，公开内容同步未完成，请稍后检查公开页面"]
          : []),
      ];
      expect(mocks.warning).toHaveBeenCalledTimes(warnings.length);
      for (const warning of warnings)
        expect(mocks.warning).toHaveBeenCalledWith(warning);
      if (warnings.length) expect(mocks.success).not.toHaveBeenCalled();
      else expect(mocks.success).toHaveBeenCalledExactlyOnceWith("更新成功");
    },
  );
});
