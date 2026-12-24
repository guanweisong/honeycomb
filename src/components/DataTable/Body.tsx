import type * as React from "react";
import { flexRender, type Table as TanStackTable } from "@tanstack/react-table";
import type { CheckedState } from "radix-ui/checkbox";
import { RetryAlert } from "@/components/Alert";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { EmptyState } from "@/components/EmptyState";
import { Checkbox } from "@/components/ui/checkbox";
import { TableBody, TableCell, TableRow } from "@/components/ui/table";
import { cn } from "cn";
import type { PinnedColumnOffsets } from "@/components/DataTable/usePinnedColumnOffsets";

interface DataTableBodyProps<TData> {
  table: TanStackTable<TData>;
  getRowLabel?: (row: TData) => string;
  columnCount: number;
  error?: boolean;
  isFetching?: boolean;
  selectableRows: boolean;
  isRowSelected: (row: TData) => boolean;
  disabledRowSelectable?: (row: TData) => boolean;
  onSelectRow: (row: TData, checked: CheckedState) => void;
  rowActions?: (row: TData) => React.ReactNode;
  onRetry?: () => void;
  pinnedColumnOffsets: PinnedColumnOffsets;
}

export function DataTableBody<TData>(props: DataTableBodyProps<TData>) {
  const {
    table,
    getRowLabel,
    columnCount,
    error,
    isFetching,
    selectableRows,
    isRowSelected,
    disabledRowSelectable,
    onSelectRow,
    rowActions,
    onRetry,
    pinnedColumnOffsets,
  } = props;
  const colSpan = columnCount + (selectableRows ? 1 : 0) + (rowActions ? 1 : 0);

  return (
    <TableBody className="relative">
      {error ? (
        <TableRow>
          <TableCell
            colSpan={colSpan}
            className="h-24 text-center text-muted-foreground"
          >
            {onRetry ? (
              <RetryAlert
                description="数据加载失败，请重试"
                retryLabel="重试"
                retrying={isFetching}
                onRetry={onRetry}
              />
            ) : (
              <Alert variant="destructive">
                <AlertDescription>数据加载失败，请重试</AlertDescription>
              </Alert>
            )}
          </TableCell>
        </TableRow>
      ) : table.getRowModel().rows.length === 0 ? (
        <TableRow>
          <TableCell
            colSpan={colSpan}
            className="h-24 text-center text-muted-foreground"
          >
            {isFetching ? null : <EmptyState title="暂无数据" />}
          </TableCell>
        </TableRow>
      ) : (
        table.getRowModel().rows.map((row) => (
          <TableRow
            key={row.id}
            className={cn(pinnedColumnOffsets.enabled && "group")}
          >
            {selectableRows && (
              <TableCell
                style={pinnedColumnOffsets.getSelectionStyle("body")}
                className={cn(
                  pinnedColumnOffsets.getSelectionStyle("body") &&
                    "bg-background group-hover:bg-muted",
                  "[&:has([role=checkbox])]:pr-2",
                )}
              >
                <Checkbox
                  aria-label={`选择记录 ${getRowLabel?.(row.original) ?? row.id}`}
                  checked={isRowSelected(row.original)}
                  onCheckedChange={(checked) =>
                    onSelectRow(row.original, checked)
                  }
                  disabled={isFetching || disabledRowSelectable?.(row.original)}
                />
              </TableCell>
            )}
            {row.getVisibleCells().map((cell) => {
              const stickyStyle = pinnedColumnOffsets.getColumnStyle(
                cell.column.id,
                "body",
              );
              return (
                <TableCell
                  key={cell.id}
                  style={stickyStyle}
                  className={cn(
                    stickyStyle && "bg-background group-hover:bg-muted",
                  )}
                >
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </TableCell>
              );
            })}
            {rowActions && (
              <TableCell
                style={pinnedColumnOffsets.getActionStyle("body")}
                className={cn(
                  pinnedColumnOffsets.getActionStyle("body") &&
                    "bg-background group-hover:bg-muted",
                )}
              >
                {rowActions(row.original)}
              </TableCell>
            )}
          </TableRow>
        ))
      )}
    </TableBody>
  );
}
