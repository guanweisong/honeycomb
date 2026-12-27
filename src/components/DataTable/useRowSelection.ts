import { useEffect, useMemo } from "react";
import {
  functionalUpdate,
  type OnChangeFn,
  type RowSelectionState,
} from "@tanstack/react-table";

export function selectedRowsById<TData>(
  selectableById: ReadonlyMap<string, TData>,
  selectedIds: readonly string[],
): TData[] {
  return [...new Set(selectedIds)].flatMap((id) => {
    const row = selectableById.get(id);
    return row === undefined ? [] : [row];
  });
}

/** Adapt the caller-owned IDs to TanStack's native selection, limited to current eligible rows. */
export function useRowSelection<TData>({
  rows,
  getRowId,
  disabledRowSelectable,
  selectedRowIds,
  onSelectedRowIdsChange,
  isFetching,
}: {
  rows: TData[];
  getRowId: (row: TData) => string;
  selectedRowIds: readonly string[];
  onSelectedRowIdsChange?: (ids: string[]) => void;
  disabledRowSelectable?: (row: TData) => boolean;
  isFetching?: boolean;
}) {
  const selectableIds = useMemo(
    () =>
      new Set(
        rows.filter((row) => !disabledRowSelectable?.(row)).map(getRowId),
      ),
    [rows, disabledRowSelectable, getRowId],
  );
  const ids = useMemo(
    () => [...new Set(selectedRowIds)].filter((id) => selectableIds.has(id)),
    [selectedRowIds, selectableIds],
  );
  const rowSelection: RowSelectionState = Object.fromEntries(
    ids.map((id) => [id, true]),
  );

  useEffect(() => {
    if (ids.length !== selectedRowIds.length) onSelectedRowIdsChange?.(ids);
  }, [ids, selectedRowIds, onSelectedRowIdsChange]);

  const onRowSelectionChange: OnChangeFn<RowSelectionState> = (updater) => {
    if (isFetching) return;
    const next = functionalUpdate(updater, rowSelection);
    onSelectedRowIdsChange?.(
      Object.keys(next).filter((id) => next[id] && selectableIds.has(id)),
    );
  };

  return { rowSelection, onRowSelectionChange };
}
