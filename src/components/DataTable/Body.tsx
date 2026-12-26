import type * as React from "react";
import { flexRender, type Table as TanStackTable } from "@tanstack/react-table";
import { RetryAlert } from "@/components/Alert";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { EmptyState } from "@/components/EmptyState";
import { Checkbox } from "@/components/ui/checkbox";
import { TableBody, TableCell, TableRow } from "@/components/ui/table";

interface DataTableBodyProps<TData> {
  table: TanStackTable<TData>;
  getRowLabel?: (row: TData) => string;
  columnCount: number;
  error?: boolean;
  isFetching?: boolean;
  selectableRows: boolean;
  rowActions?: (row: TData) => React.ReactNode;
  onRetry?: () => void;
}

export function DataTableBody<TData>(props: DataTableBodyProps<TData>) {
  const {
    table,
    getRowLabel,
    columnCount,
    error,
    isFetching,
    selectableRows,
    rowActions,
    onRetry,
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
          <TableRow key={row.id} className="group">
            {selectableRows && (
              <TableCell className="sticky left-0 z-[1] bg-background group-hover:bg-muted [&:has([role=checkbox])]:pr-2">
                <Checkbox
                  aria-label={`选择记录 ${getRowLabel?.(row.original) ?? row.id}`}
                  checked={row.getIsSelected()}
                  onCheckedChange={(checked) =>
                    row.toggleSelected(checked === true)
                  }
                  disabled={isFetching || !row.getCanSelect()}
                />
              </TableCell>
            )}
            {row.getVisibleCells().map((cell) => (
              <TableCell key={cell.id}>
                {flexRender(cell.column.columnDef.cell, cell.getContext())}
              </TableCell>
            ))}
            {rowActions && (
              <TableCell className="sticky right-0 z-[1] bg-background group-hover:bg-muted">
                {rowActions(row.original)}
              </TableCell>
            )}
          </TableRow>
        ))
      )}
    </TableBody>
  );
}
