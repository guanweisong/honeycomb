import { flexRender, type Table as TanStackTable } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, Filter } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "cn";
import { MultiSelect } from "@/components/MultiSelect";

interface DataTableHeaderProps<TData> {
  table: TanStackTable<TData>;
  selectableRows: boolean;
  isFetching?: boolean;
  hasRowActions: boolean;
}

export function DataTableHeader<TData>(props: DataTableHeaderProps<TData>) {
  const { table, selectableRows, isFetching, hasRowActions } = props;

  return (
    <TableHeader className="[&_tr]:border-b">
      {table.getHeaderGroups().map((headerGroup) => (
        <TableRow key={headerGroup.id}>
          {selectableRows && (
            <TableHead
              data-pinned-side="left"
              className="sticky left-0 z-[2] bg-background [&:has([role=checkbox])]:pr-2"
            >
              <Checkbox
                aria-label="选择当前页全部可选行"
                disabled={isFetching}
                checked={table.getIsAllPageRowsSelected()}
                onCheckedChange={(checked) =>
                  table.toggleAllPageRowsSelected(checked === true)
                }
              />
            </TableHead>
          )}
          {headerGroup.headers.map((header) => {
            const column = header.column;
            const filterOptions = column.columnDef.meta?.filterOptions;
            const isSorted = column.getIsSorted();
            const rawFilterValue: unknown = column.getFilterValue();
            const filterValue = Array.isArray(rawFilterValue)
              ? rawFilterValue.filter(
                  (value): value is string => typeof value === "string",
                )
              : [];
            const isFiltered = filterValue.length;
            return (
              <TableHead
                key={header.id}
                colSpan={header.colSpan}
                aria-sort={
                  column.getCanSort()
                    ? isSorted === "asc"
                      ? "ascending"
                      : isSorted === "desc"
                        ? "descending"
                        : "none"
                    : undefined
                }
              >
                <div className="flex items-center gap-1">
                  {column.getCanSort() ? (
                    <button
                      type="button"
                      disabled={isFetching}
                      onClick={() => column.toggleSorting()}
                      className="inline-flex items-center gap-1 cursor-pointer select-none disabled:cursor-default"
                    >
                      {flexRender(column.columnDef.header, header.getContext())}
                      {isSorted === "asc" ? (
                        <ArrowUp size={16} aria-hidden />
                      ) : isSorted === "desc" ? (
                        <ArrowDown size={16} aria-hidden />
                      ) : (
                        <ArrowUpDown
                          size={16}
                          aria-hidden
                          className="text-muted-foreground"
                        />
                      )}
                    </button>
                  ) : (
                    flexRender(column.columnDef.header, header.getContext())
                  )}
                  {filterOptions && filterOptions.length > 0 && (
                    <MultiSelect
                      trigger={
                        <Button
                          type="button"
                          disabled={isFetching}
                          aria-label={`筛选${typeof column.columnDef.header === "string" ? column.columnDef.header : column.id}`}
                          variant="ghost"
                          size="icon"
                          className={cn(
                            "h-4 w-4 p-0",
                            isFiltered
                              ? "text-blue-600"
                              : "text-muted-foreground",
                          )}
                          onClick={(event) => event.stopPropagation()}
                        >
                          <Filter size={14} aria-hidden />
                        </Button>
                      }
                      options={filterOptions}
                      disabled={isFetching}
                      value={filterValue}
                      onChange={(value) => {
                        if (!isFetching) column.setFilterValue(value);
                      }}
                    />
                  )}
                </div>
              </TableHead>
            );
          })}
          {hasRowActions && (
            <TableHead
              data-pinned-side="right"
              className="sticky right-0 z-[2] bg-background"
            >
              操作
            </TableHead>
          )}
        </TableRow>
      ))}
    </TableHeader>
  );
}
