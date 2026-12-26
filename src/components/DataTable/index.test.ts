import React from "react";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { afterEach, describe, expect, it } from "vitest";
import { DataTable, type DataTableProps } from "@/components/DataTable";
import { useAdminTableState } from "@/app/admin/(dashboard)/lib/use-admin-table-state";

type Person = { id: string; name: string; role: string; locked?: boolean };
const people: Person[] = [
  { id: "locked", name: "Alice", role: "admin", locked: true },
  { id: "active", name: "Bob", role: "member" },
];
const columns: ColumnDef<Person>[] = [
  { accessorKey: "name", header: "姓名", enableSorting: true },
  {
    accessorKey: "role",
    header: "角色",
    meta: {
      filterOptions: [
        { label: "管理员", value: "admin" },
        { label: "成员", value: "member" },
      ],
    },
  },
];

function Harness(
  props: Partial<DataTableProps<Person>> & { pagination?: boolean },
) {
  const { pagination, ...tableProps } = props;
  const state = useAdminTableState(pagination);
  return React.createElement(
    React.Fragment,
    null,
    React.createElement(DataTable<Person>, {
      columns,
      getRowId: state.getRowId,
      getRowLabel: (row) => row.name,
      data: { list: people, total: 41 },
      selectableRows: true,
      requestState: state.requestState,
      selectedRowIds: state.selectedRowIds,
      onSelectedRowIdsChange: state.setSelectedRowIds,
      ...tableProps,
    }),
    React.createElement(
      "output",
      { "data-testid": "params" },
      JSON.stringify(state.requestState.requestParams),
    ),
    React.createElement(
      "output",
      { "data-testid": "selected" },
      JSON.stringify(state.selectedRowIds),
    ),
  );
}

afterEach(cleanup);

describe("DataTable", () => {
  it.each([true, false])(
    "renders supplied server rows without client-side slicing (pagination: %s)",
    (pagination) => {
      const rows = Array.from({ length: 25 }, (_, index) => ({
        id: `row-${index}`,
        name: `Person ${index}`,
        role: "member",
      }));
      const { container } = render(
        React.createElement(Harness, {
          data: { list: rows, total: 100 },
          pagination,
        }),
      );
      expect(container.querySelectorAll("tbody tr")).toHaveLength(25);
      expect(container.textContent).toContain("Person 24");
    },
  );

  it("renders static and table-aware toolbar content", () => {
    const { getByRole, getByTestId, rerender } = render(
      React.createElement(Harness, {
        pagination: false,
        toolBar: React.createElement("button", { type: "button" }, "添加"),
      }),
    );
    expect(getByRole("button", { name: "添加" })).toBeDefined();
    rerender(
      React.createElement(Harness, {
        pagination: false,
        toolBar: (table) =>
          React.createElement(
            "span",
            { "data-testid": "row-count" },
            table.getRowModel().rows.length,
          ),
      }),
    );
    expect(getByTestId("row-count").textContent).toBe("2");
  });

  it("updates controlled pagination, sorting and filters and clears selection", async () => {
    const { getByRole, getByTestId } = render(React.createElement(Harness));
    const params = () => JSON.parse(getByTestId("params").textContent ?? "{}");
    const selected = () =>
      JSON.parse(getByTestId("selected").textContent ?? "[]");
    expect(params()).toEqual({ page: 1, limit: 20 });
    fireEvent.click(getByRole("checkbox", { name: "选择记录 Bob" }));
    expect(selected()).toEqual(["active"]);
    fireEvent.click(getByRole("button", { name: "下一页" }));
    expect(params()).toEqual({ page: 2, limit: 20 });
    expect(selected()).toEqual([]);
    fireEvent.click(getByRole("checkbox", { name: "选择记录 Bob" }));
    fireEvent.click(getByRole("button", { name: "姓名" }));
    expect(
      getByRole("columnheader", { name: "姓名" }).getAttribute("aria-sort"),
    ).toBe("ascending");
    expect(params()).toEqual({
      page: 1,
      limit: 20,
      sortField: "name",
      sortOrder: "asc",
    });
    expect(selected()).toEqual([]);
    fireEvent.click(getByRole("checkbox", { name: "选择记录 Bob" }));

    fireEvent.keyDown(getByRole("button", { name: "筛选角色" }), {
      key: "Enter",
    });
    fireEvent.click(
      await waitFor(() => getByRole("menuitemcheckbox", { name: "管理员" })),
    );
    expect(params()).toEqual({
      page: 1,
      limit: 20,
      sortField: "name",
      sortOrder: "asc",
      role: ["admin"],
    });
    expect(selected()).toEqual([]);
  });

  it("names selection and filter controls and guards actual requests while fetching", () => {
    const { getByRole, getByTestId, rerender } = render(
      React.createElement(Harness, { pagination: false }),
    );
    expect(
      getByRole("checkbox", { name: "选择当前页全部可选行" }),
    ).toBeDefined();
    expect(getByRole("checkbox", { name: "选择记录 Bob" })).toBeDefined();
    expect(getByRole("button", { name: "筛选角色" })).toBeDefined();
    const sort = getByRole("button", { name: "姓名" });
    sort.focus();
    expect(document.activeElement).toBe(sort);
    rerender(
      React.createElement(Harness, { pagination: false, isFetching: true }),
    );
    expect(sort.hasAttribute("disabled")).toBe(true);
    expect(
      getByRole("checkbox", { name: "选择记录 Bob" }).hasAttribute("disabled"),
    ).toBe(true);
    fireEvent.click(sort);
    fireEvent.click(getByRole("checkbox", { name: "选择记录 Bob" }));
    fireEvent.keyDown(getByRole("button", { name: "筛选角色" }), {
      key: "Enter",
    });
    expect(JSON.parse(getByTestId("params").textContent ?? "{}")).toEqual({});
    expect(JSON.parse(getByTestId("selected").textContent ?? "[]")).toEqual([]);
  });

  it("selects and clears only selectable rows on the current page", () => {
    const { getByRole, getByTestId } = render(
      React.createElement(Harness, {
        disabledRowSelectable: (row) => Boolean(row.locked),
      }),
    );
    const header = getByRole("checkbox", { name: "选择当前页全部可选行" });
    expect(
      getByRole("checkbox", { name: "选择记录 Alice" }).hasAttribute(
        "disabled",
      ),
    ).toBe(true);
    fireEvent.click(header);
    expect(JSON.parse(getByTestId("selected").textContent ?? "[]")).toEqual([
      "active",
    ]);
    expect(header.getAttribute("data-state")).toBe("checked");
    fireEvent.click(header);
    expect(JSON.parse(getByTestId("selected").textContent ?? "[]")).toEqual([]);
  });

  it("renders empty state and pagination", () => {
    const { container } = render(
      React.createElement(Harness, { data: { list: [], total: 0 } }),
    );
    expect(container.textContent).toContain("暂无数据");
    expect(container.textContent).toContain("第 0 / 1 页， 共 0 条");
  });

  it("only offers retry when available and not already fetching", () => {
    const props = { data: { list: [], total: 0 }, error: true };
    const { getByRole, queryByRole, rerender } = render(
      React.createElement(Harness, props),
    );
    expect(queryByRole("button", { name: "重试" })).toBeNull();
    rerender(
      React.createElement(Harness, {
        ...props,
        onRetry: () => {},
        isFetching: true,
      }),
    );
    expect(getByRole("button", { name: "重试" }).hasAttribute("disabled")).toBe(
      true,
    );
  });

  it.each([true, false])(
    "refetches failed query without changing its key (pagination: %s)",
    async (pagination) => {
      const client = new QueryClient({
        defaultOptions: { queries: { retry: false, gcTime: Infinity } },
      });
      const requests: unknown[] = [];
      function QueryHarness() {
        const state = useAdminTableState(pagination);
        const params = state.requestState.requestParams;
        const query = useQuery({
          queryKey: ["people", params],
          queryFn: async () => {
            requests.push(params);
            if (requests.length === 1) throw new Error("Temporary failure");
            return { list: people, total: people.length };
          },
        });
        return React.createElement(DataTable<Person>, {
          columns,
          getRowId: state.getRowId,
          requestState: state.requestState,
          data: query.data ?? { list: [], total: 0 },
          error: query.isError,
          isFetching: query.isFetching,
          onRetry: () => {
            void query.refetch();
          },
        });
      }
      const { getByRole, container } = render(
        React.createElement(
          QueryClientProvider,
          { client },
          React.createElement(QueryHarness),
        ),
      );
      await waitFor(() =>
        expect(container.textContent).toContain("数据加载失败，请重试"),
      );
      expect(requests).toHaveLength(1);
      const key = client.getQueryCache().getAll()[0]?.queryKey;
      fireEvent.click(getByRole("button", { name: "重试" }));
      await waitFor(() => expect(container.textContent).toContain("Alice"));
      expect(requests).toHaveLength(2);
      expect(requests[1]).toEqual(requests[0]);
      expect(client.getQueryCache().getAll()).toHaveLength(1);
      expect(client.getQueryCache().getAll()[0]?.queryKey).toEqual(key);
      expect(container.textContent).not.toContain("数据加载失败，请重试");
      client.clear();
    },
  );
});
