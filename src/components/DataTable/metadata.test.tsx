import type { ColumnDef, ColumnMeta } from "@tanstack/react-table";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DataTable } from "@/components/DataTable";

type Row = { id: string; status: string };

// Authored metadata must be rejected at its source, not silently ignored in a render.
const invalidMetadata: ColumnMeta<Row, unknown> = {
  // @ts-expect-error Filter labels share MultiSelect's string contract.
  filterOptions: [{ label: 123, value: "draft" }],
};
void invalidMetadata;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("clamps a deleted last page after its refreshed total arrives", async () => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const onChange = vi.fn();
  const onSelectionChange = vi.fn();
  const getRowId = (row: Row) => row.id;
  const columns: ColumnDef<Row>[] = [{ accessorKey: "status", header: "状态" }];
  const table = (total: number, isFetching = false) => (
    <DataTable
      columns={columns}
      getRowId={getRowId}
      data={{ list: [], total }}
      isFetching={isFetching}
      onChange={onChange}
      onSelectionChange={onSelectionChange}
    />
  );
  const { getByRole, rerender } = render(table(21));
  fireEvent.click(getByRole("button", { name: "下一页" }));
  expect(onChange).toHaveBeenLastCalledWith({ page: 2, limit: 20 });
  onSelectionChange.mockClear();

  rerender(table(20, true));
  expect(onChange).toHaveBeenLastCalledWith({ page: 2, limit: 20 });
  expect(onSelectionChange).not.toHaveBeenCalled();
  rerender(table(20));

  await waitFor(() =>
    expect(onChange).toHaveBeenLastCalledWith({ page: 1, limit: 20 }),
  );
  expect(onSelectionChange).toHaveBeenCalledWith([]);
});

it("preserves the authored filter option contract through the real table header", async () => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const scroll = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = () => {};
  try {
    const columns: ColumnDef<Row>[] = [
      {
        accessorKey: "status",
        header: "状态",
        meta: {
          filterOptions: [
            { label: "草稿", value: "draft" },
            { label: "已停用", value: "disabled", disabled: true },
          ],
        },
      },
    ];
    const { getByRole } = render(
      <DataTable
        columns={columns}
        getRowId={(row) => row.id}
        data={{ list: [{ id: "one", status: "draft" }], total: 1 }}
        pagination={false}
      />,
    );
    fireEvent.click(getByRole("button", { name: "筛选状态" }));
    await waitFor(() =>
      expect(
        getByRole("option", { name: "已停用（未选中）" }).getAttribute(
          "aria-disabled",
        ),
      ).toBe("true"),
    );
    expect(
      getByRole("option", { name: "草稿（未选中）" }).getAttribute(
        "aria-disabled",
      ),
    ).toBe("false");
  } finally {
    Element.prototype.scrollIntoView = scroll;
  }
});
