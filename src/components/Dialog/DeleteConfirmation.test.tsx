import { act } from "react";
import { getByRole } from "@testing-library/dom";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { DeleteConfirmation } from "./DeleteConfirmation";

it("keeps the approved batch count and targets until the dialog is reopened", async () => {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const remove = vi.fn().mockResolvedValue(false);
  const render = (ids: string[]) =>
    act(async () =>
      root.render(
        <DeleteConfirmation
          batch
          count={ids.length}
          onOK={() => remove(ids)}
        />,
      ),
    );
  const open = () =>
    act(async () =>
      getByRole(container, "button", { name: "批量删除" }).click(),
    );
  try {
    await render(["one", "two"]);
    await open();
    await render(["three"]);
    const dialog = getByRole(document.body, "alertdialog");
    expect(dialog.textContent).toContain("2 条记录");
    await act(async () =>
      getByRole(dialog, "button", { name: "确定" }).click(),
    );
    expect(remove).toHaveBeenNthCalledWith(1, ["one", "two"]);
    await act(async () =>
      getByRole(dialog, "button", { name: "取消" }).click(),
    );
    await open();
    const reopened = getByRole(document.body, "alertdialog");
    expect(reopened.textContent).toContain("1 条记录");
    await act(async () =>
      getByRole(reopened, "button", { name: "确定" }).click(),
    );
    expect(remove).toHaveBeenNthCalledWith(2, ["three"]);
  } finally {
    await act(async () => root.unmount());
    container.remove();
  }
});
