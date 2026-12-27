import type * as React from "react";
import type {
  ColumnDef,
  RowData,
  ColumnFiltersState,
  SortingState,
  Table,
} from "@tanstack/react-table";
import type { MultiSelectOption } from "@/components/MultiSelect";

import type { PaginationInput } from "@/lib/validation/pagination";
export type DataTablePaginationState = Required<
  Pick<PaginationInput, "page" | "limit">
>;

export interface DataTableDataSource<TData> {
  list: TData[];
  total: number;
}

export interface DataTableQueryParams extends PaginationInput {
  [filter: string]: unknown;
}

export interface DataTableProps<TData> {
  columns: ColumnDef<TData>[];
  /** 稳定业务标识，用于行渲染及刷新后的选择对齐。 */
  getRowId: (row: TData) => string;
  /** 用于行选择控件的可读名称；未提供时使用稳定业务 ID。 */
  getRowLabel?: (row: TData) => string;
  data: DataTableDataSource<TData>;
  isFetching?: boolean;
  error?: boolean;
  onRetry?: () => void;
  selectableRows?: boolean;
  disabledRowSelectable?: (row: TData) => boolean;
  selectedRowIds?: readonly string[];
  onSelectedRowIdsChange?: (ids: string[]) => void;
  rowActions?: (row: TData) => React.ReactNode;
  toolBar?: React.ReactNode | ((table: Table<TData>) => React.ReactNode);
  className?: string;
  maxHeightRem?: number;
  /** Use the table state that also drives a caller-owned list request. */
  requestState: UseDataTableStateResult;
}

declare module "@tanstack/react-table" {
  // TanStack's extension point requires the original generic parameters.
  // oxlint-disable-next-line typescript/no-unused-vars
  interface ColumnMeta<TData extends RowData, TValue> {
    filterOptions?: MultiSelectOption[];
  }
}

export interface DataTableRequestState {
  pagination: boolean;
  paginationState: DataTablePaginationState;
  sorting: SortingState;
  columnFilters: ColumnFiltersState;
}

export interface UseDataTableStateOptions {
  pagination: boolean;
  clearSelection: () => void;
}

export interface UseDataTableStateResult {
  pagination: boolean;
  sorting: SortingState;
  columnFilters: ColumnFiltersState;
  paginationState: DataTablePaginationState;
  requestParams: DataTableQueryParams;
  handlePaginationChange: (value: DataTablePaginationState) => void;
  handleSortingChange: React.Dispatch<React.SetStateAction<SortingState>>;
  handleColumnFiltersChange: React.Dispatch<
    React.SetStateAction<ColumnFiltersState>
  >;
}
