import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  normalizeDataTableParams,
  normalizeFilters,
  useDataTableState,
} from "@/components/DataTable/useDataTableState";

afterEach(cleanup);

describe("DataTable state", () => {
  it("normalizes filters and request state without pagination when disabled", () => {
    const columnFilters = [{ id: "status", value: ["published"] }];
    expect(normalizeFilters(columnFilters)).toEqual({ status: ["published"] });
    expect(
      normalizeFilters([
        { id: "status", value: "old" },
        { id: "status", value: "new" },
        { id: "__proto__", value: "literal" },
      ]),
    ).toEqual({ status: "new", ["__proto__"]: "literal" });
    expect(
      normalizeDataTableParams({
        pagination: false,
        paginationState: { page: 3, limit: 20 },
        sorting: [{ id: "createdAt", desc: true }],
        columnFilters,
      }),
    ).toEqual({
      sortField: "createdAt",
      sortOrder: "desc",
      status: ["published"],
    });
  });

  it("derives request params and resets page and selection after changes", () => {
    const clearSelection = vi.fn();
    const { result } = renderHook(() =>
      useDataTableState({ pagination: true, clearSelection }),
    );
    expect(result.current.requestParams).toEqual({ page: 1, limit: 20 });
    expect(clearSelection).not.toHaveBeenCalled();
    act(() => result.current.handlePaginationChange({ page: 3, limit: 20 }));
    expect(result.current.requestParams).toEqual({ page: 3, limit: 20 });
    expect(clearSelection).toHaveBeenCalledTimes(1);
    act(() =>
      result.current.handleSortingChange([{ id: "createdAt", desc: true }]),
    );
    expect(result.current.requestParams).toEqual({
      page: 1,
      limit: 20,
      sortField: "createdAt",
      sortOrder: "desc",
    });
    expect(clearSelection).toHaveBeenCalledTimes(2);
    act(() =>
      result.current.handleColumnFiltersChange([
        { id: "status", value: ["published"] },
      ]),
    );
    expect(result.current.requestParams).toEqual({
      page: 1,
      limit: 20,
      sortField: "createdAt",
      sortOrder: "desc",
      status: ["published"],
    });
    expect(clearSelection).toHaveBeenCalledTimes(3);
  });

  it("clears selection synchronously before rendering a new query", () => {
    const events: string[] = [];
    const { result } = renderHook(() => {
      const state = useDataTableState({
        pagination: true,
        clearSelection: () => events.push("clear"),
      });
      if (state.requestParams.name === "search") events.push("query");
      return state;
    });
    events.length = 0;
    act(() => {
      result.current.handleColumnFiltersChange([
        { id: "name", value: "search" },
      ]);
      events.push("event-end");
    });
    expect(events).toEqual(["clear", "event-end", "query"]);
  });
});
