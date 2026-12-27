import { useEffect } from "react";
import { useReactTable, getCoreRowModel } from "@tanstack/react-table";

import { Table } from "@/components/ui/table";
import { cn } from "cn";
import { DataTableBody } from "@/components/DataTable/Body";
import { DataTableHeader } from "@/components/DataTable/Header";
import { DataTablePagination } from "@/components/DataTable/Pagination";
import { PinnedColumnShadow } from "@/components/DataTable/PinnedColumnShadow";
import { usePinnedColumnShadows } from "@/components/DataTable/usePinnedColumnShadows";
import { useRowSelection } from "@/components/DataTable/useRowSelection";
import LoadingState from "@/components/LoadingState";
import type { DataTableProps } from "@/components/DataTable/types";

export type { DataTableProps } from "@/components/DataTable/types";

const emptySelection: readonly string[] = [];

export function DataTable<TData>(props: DataTableProps<TData>) {
  const {
    columns,
    getRowId,
    getRowLabel,
    data,
    isFetching,
    error,
    onRetry,
    selectableRows = false,
    disabledRowSelectable,
    selectedRowIds = emptySelection,
    onSelectedRowIdsChange,
    rowActions,
    toolBar,
    className,
    maxHeightRem = 15,
    requestState,
  } = props;

  const {
    pagination,
    sorting,
    columnFilters,
    paginationState,
    handlePaginationChange,
    handleSortingChange,
    handleColumnFiltersChange,
  } = requestState;

  const lastPage = Math.max(1, Math.ceil(data.total / paginationState.limit));
  useEffect(() => {
    if (
      pagination &&
      !isFetching &&
      !error &&
      paginationState.page > lastPage
    ) {
      handlePaginationChange({ ...paginationState, page: lastPage });
    }
  }, [
    pagination,
    isFetching,
    error,
    paginationState,
    lastPage,
    handlePaginationChange,
  ]);

  const { rowSelection, onRowSelectionChange } = useRowSelection({
    rows: data.list,
    isFetching,
    getRowId,
    selectedRowIds,
    onSelectedRowIdsChange,
    disabledRowSelectable,
  });

  // oxlint-disable-next-line react/incompatible-library -- TanStack Table 使用可变辅助对象，此处仅隔离 React Compiler 抑制范围。
  const table = useReactTable({
    data: data.list,
    columns,
    getRowId,
    defaultColumn: {
      enableSorting: false,
    },
    state: {
      rowSelection,
      sorting,
      columnFilters,
      pagination: pagination
        ? {
            pageIndex: paginationState.page - 1,
            pageSize: paginationState.limit,
          }
        : undefined,
    },
    pageCount: pagination ? Math.ceil(data.total / paginationState.limit) : 1,
    enableRowSelection: (row) => !disabledRowSelectable?.(row.original),
    onRowSelectionChange,
    manualPagination: true,
    manualSorting: true,
    manualFiltering: true,
    onSortingChange: handleSortingChange,
    onColumnFiltersChange: handleColumnFiltersChange,
    getCoreRowModel: getCoreRowModel(),
  });

  const { wrapperRef, shadowOverlays } = usePinnedColumnShadows(
    selectableRows,
    Boolean(rowActions),
  );

  return (
    <div className={cn("flex min-h-0 flex-col gap-2", className)}>
      {typeof toolBar === "function" ? toolBar(table) : toolBar}
      <div
        ref={wrapperRef}
        className="relative flex min-h-0 flex-col overflow-hidden rounded-md border"
        style={{ maxHeight: `calc(100dvh - ${maxHeightRem}rem)` }}
      >
        <Table
          containerClassName="min-h-0 overflow-auto"
          className="w-full [&_thead]:sticky [&_thead]:top-0 [&_thead]:z-10 [&_thead]:bg-background"
        >
          <DataTableHeader
            table={table}
            isFetching={isFetching}
            selectableRows={selectableRows}
            hasRowActions={Boolean(rowActions)}
          />
          <DataTableBody
            getRowLabel={getRowLabel}
            table={table}
            columnCount={columns.length}
            error={error}
            isFetching={isFetching}
            selectableRows={selectableRows}
            rowActions={rowActions}
            onRetry={onRetry}
          />
        </Table>
        {shadowOverlays.map((overlay) => (
          <PinnedColumnShadow
            key={overlay.edge}
            edge={overlay.edge}
            style={overlay.style}
          />
        ))}
        {isFetching && (
          <div className="absolute inset-0 bg-background/50 backdrop-blur-[2px] flex items-center justify-center z-10">
            <LoadingState
              variant="inline"
              label="正在加载中..."
              visuallyHiddenLabel
            />
          </div>
        )}
      </div>
      {pagination && (
        <DataTablePagination
          total={data.total}
          isFetching={isFetching}
          paginationState={paginationState}
          onPaginationChange={handlePaginationChange}
        />
      )}
    </div>
  );
}
