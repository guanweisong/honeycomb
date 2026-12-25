// @vitest-environment node

import {
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { adminDateColumn } from "./admin-date-column";
import { TableCell } from "@/components/ui/table";
import { linkTableColumns } from "@/app/admin/(dashboard)/link/components/link-columns";
import { commentTableColumns } from "@/app/admin/(dashboard)/comment/components/columns/comment-columns";
import { userTableColumns } from "@/app/admin/(dashboard)/user/components/columns/user-columns";
import { tagTableColumns } from "@/app/admin/(dashboard)/tag/components/tag-table-columns";

it("keeps timestamp sort keys, owner labels and non-wrapping rendering", () => {
  const data = [{ createdAt: new Date(2026, 0, 2, 3, 4, 5), updatedAt: null }];
  const columns = [
    adminDateColumn<(typeof data)[number]>("createdAt", "发表时间"),
    adminDateColumn<(typeof data)[number]>("updatedAt", "最后更新日期", false),
  ];
  function Table() {
    const table = useReactTable({
      data,
      columns,
      getCoreRowModel: getCoreRowModel(),
    });
    return (
      <table>
        <thead>
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              {group.headers.map((header) => (
                <th key={header.id} data-sort={header.column.getCanSort()}>
                  {flexRender(
                    header.column.columnDef.header,
                    header.getContext(),
                  )}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map((row) => (
            <tr key={row.id}>
              {row.getVisibleCells().map((cell) => (
                <TableCell key={cell.id} data-column={cell.column.id}>
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </TableCell>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    );
  }
  const html = renderToStaticMarkup(<Table />);
  expect(html).toContain('data-sort="true">发表时间');
  expect(html).toContain('data-sort="false">最后更新日期');
  expect(html).toMatch(
    /class="[^"]*whitespace-nowrap[^"]*"[^>]*data-column="createdAt">2026-01-02 03:04:05/,
  );
  expect(html).toMatch(/data-column="updatedAt">-<\/td>/);
});

it("preserves non-sortable dates in links/comments and sortable dates in users/tags", () => {
  for (const [columns, sorting] of [
    [linkTableColumns, false],
    [commentTableColumns, false],
    [userTableColumns, true],
    [tagTableColumns, true],
  ] as const) {
    const dates = columns.filter(
      (column) =>
        "accessorKey" in column &&
        (column.accessorKey === "createdAt" ||
          column.accessorKey === "updatedAt"),
    );
    expect(dates.length).toBeGreaterThan(0);
    expect(dates.every((date) => date.enableSorting === sorting)).toBe(true);
  }
});
