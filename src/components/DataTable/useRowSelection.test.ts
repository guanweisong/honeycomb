import { act, renderHook, cleanup } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useRowSelection } from "@/components/DataTable/useRowSelection";
import { useAdminTableState } from "@/app/admin/(dashboard)/lib/use-admin-table-state";

type Row = { id: string; disabled?: boolean; version?: number };
const rows: Row[] = [
  { id: "disabled", disabled: true },
  { id: "first", version: 1 },
  { id: "second", version: 2 },
];
const getRowId = (row: Row) => row.id;
const disabledRowSelectable = (row: Row) => Boolean(row.disabled);

afterEach(cleanup);

it("prunes missing, duplicate and disabled IDs before applying native TanStack selection updates", () => {
  const onSelectedRowIdsChange = vi.fn();
  const { result } = renderHook(() =>
    useRowSelection({
      rows,
      getRowId,
      disabledRowSelectable,
      onSelectedRowIdsChange,
      selectedRowIds: ["first", "first", "disabled", "missing"],
    }),
  );
  expect(result.current.rowSelection).toEqual({ first: true });
  expect(onSelectedRowIdsChange).toHaveBeenLastCalledWith(["first"]);
  act(() =>
    result.current.onRowSelectionChange((current) => ({
      ...current,
      second: true,
      missing: true,
      disabled: true,
    })),
  );
  expect(onSelectedRowIdsChange).toHaveBeenLastCalledWith(["first", "second"]);
  act(() =>
    result.current.onRowSelectionChange({ first: false, second: true }),
  );
  expect(onSelectedRowIdsChange).toHaveBeenLastCalledWith(["second"]);
});

it("preserves current IDs while fetching and ignores selection commands", () => {
  const onSelectedRowIdsChange = vi.fn();
  const { result } = renderHook(() =>
    useRowSelection({
      rows,
      getRowId,
      selectedRowIds: ["first"],
      onSelectedRowIdsChange,
      isFetching: true,
    }),
  );
  act(() =>
    result.current.onRowSelectionChange({ first: false, second: true }),
  );
  expect(onSelectedRowIdsChange).not.toHaveBeenCalled();
  expect(result.current.rowSelection).toEqual({ first: true });
});

it("admin selection returns the latest version of each selected row, excluding missing and disabled rows", () => {
  const { result } = renderHook(() => useAdminTableState());
  act(() =>
    result.current.setSelectedRowIds(["first", "second", "disabled", "first"]),
  );
  expect(result.current.getSelectedRows(rows, disabledRowSelectable)).toEqual([
    rows[1],
    rows[2],
  ]);
  const refreshed = [
    { id: "first", version: 3 },
    { id: "second", disabled: true },
  ];
  expect(
    result.current.getSelectedRows(refreshed, disabledRowSelectable),
  ).toEqual([refreshed[0]]);
  expect(
    result.current.getSelectedRows(undefined, disabledRowSelectable),
  ).toEqual([]);
});
