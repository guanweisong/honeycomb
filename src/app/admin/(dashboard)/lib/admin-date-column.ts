import type { ColumnDef } from "@tanstack/react-table";
import { formatAdminDateTime } from "@/lib/ui/admin-date-time";

type DateValue = Parameters<typeof formatAdminDateTime>[0];

/** Shared timestamp column; TableCell owns non-wrapping layout. */
export function adminDateColumn<
  T extends { createdAt?: DateValue; updatedAt?: DateValue },
>(
  accessorKey: "createdAt" | "updatedAt",
  header: string,
  enableSorting = true,
): ColumnDef<T> {
  return {
    accessorKey,
    header,
    enableSorting,
    cell: ({ row }) => formatAdminDateTime(row.original[accessorKey]),
  };
}
