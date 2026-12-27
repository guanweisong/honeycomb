import type { ColumnDef, ColumnMeta } from "@tanstack/react-table";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { DataTable } from "@/components/DataTable";
import { useAdminTableState } from "@/app/admin/(dashboard)/lib/use-admin-table-state";

type Row = { id: string; status: string };

// Authored metadata must be rejected at source rather than silently ignored.
const invalidMetadata: ColumnMeta<Row, unknown> = {
  // @ts-expect-error Filter labels share the string contract.
  filterOptions: [{ label: 123, value: "draft" }],
};
void invalidMetadata;
afterEach(cleanup);

it("clamps a deleted last page after its refreshed total arrives", async () => {
  const columns: ColumnDef<Row>[] = [{ accessorKey: "status", header: "状态" }];
  function Harness({
    total,
    isFetching = false,
  }: {
    total: number;
    isFetching?: boolean;
  }) {
    const state = useAdminTableState();
    return (
      <>
        <DataTable
          columns={columns}
          getRowId={state.getRowId}
          requestState={state.requestState}
          data={{ list: [{ id: "one", status: "draft" }], total }}
          isFetching={isFetching}
          selectableRows
          selectedRowIds={state.selectedRowIds}
          onSelectedRowIdsChange={state.setSelectedRowIds}
        />
        <output data-testid="page">
          {state.requestState.requestParams.page}
        </output>
      </>
    );
  }
  const { getByRole, getByTestId, rerender } = render(<Harness total={21} />);
  fireEvent.click(getByRole("button", { name: "下一页" }));
  expect(getByTestId("page").textContent).toBe("2");
  const selected = getByRole("checkbox", { name: "选择记录 one" });
  fireEvent.click(selected);
  expect(selected.getAttribute("aria-checked")).toBe("true");
  rerender(<Harness total={20} isFetching />);
  expect(selected.getAttribute("aria-checked")).toBe("true");
  expect(getByTestId("page").textContent).toBe("2");
  rerender(<Harness total={20} />);
  await waitFor(() => expect(getByTestId("page").textContent).toBe("1"));
  expect(selected.getAttribute("aria-checked")).toBe("false");
});

it("preserves authored disabled filter options through the real table header", async () => {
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
  function Harness() {
    const state = useAdminTableState(false);
    return (
      <DataTable
        columns={columns}
        getRowId={state.getRowId}
        requestState={state.requestState}
        data={{ list: [{ id: "one", status: "draft" }], total: 1 }}
      />
    );
  }
  const { getByRole } = render(<Harness />);
  fireEvent.keyDown(getByRole("button", { name: "筛选状态" }), {
    key: "Enter",
  });
  await waitFor(() =>
    expect(
      getByRole("menuitemcheckbox", { name: "已停用" }).getAttribute(
        "aria-disabled",
      ),
    ).toBe("true"),
  );
  expect(
    getByRole("menuitemcheckbox", { name: "草稿" }).hasAttribute(
      "aria-disabled",
    ),
  ).toBe(false);
});
