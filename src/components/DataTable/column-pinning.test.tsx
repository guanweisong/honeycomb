import { requireDefined } from "@tests/helpers/require-defined";
import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
} from "@testing-library/react";
import type { ColumnDef } from "@tanstack/react-table";
import { afterEach, expect, it, vi } from "vitest";
import { DataTable } from "@/components/DataTable";
import { useAdminTableState } from "@/app/admin/(dashboard)/lib/use-admin-table-state";
import { Button } from "@/components/ui/button";

type RecordRow = {
  id: string;
  a: string;
  c: string;
};
const rows = [{ id: "one", a: "a", c: "c" }];
const columns: ColumnDef<RecordRow>[] = [
  { accessorKey: "a", header: "A" },
  { accessorKey: "c", header: "C" },
];

function TableHarness() {
  const state = useAdminTableState(false);
  return (
    <DataTable
      columns={columns}
      getRowId={state.getRowId}
      requestState={state.requestState}
      selectableRows
      selectedRowIds={state.selectedRowIds}
      onSelectedRowIdsChange={state.setSelectedRowIds}
      rowActions={() => <Button>操作记录</Button>}
      data={{ list: rows, total: 1 }}
    />
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("keeps only edge cells sticky and tracks their actual widths for continuous scroll shadows", async () => {
  const widths: Record<string, number> = {
    selection: 30,
    A: 110,
    C: 250,
    操作: 85,
  };
  const observers = new Set<() => void>();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private callback: () => void) {
        observers.add(callback);
      }
      observe() {}
      unobserve() {}
      disconnect() {
        observers.delete(this.callback);
      }
    },
  );
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(
    function (this: HTMLElement) {
      return this.dataset.slot === "table-container" ? 500 : 0;
    },
  );
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockImplementation(
    function (this: HTMLElement) {
      return this.dataset.slot === "table-container" ? 900 : 0;
    },
  );
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(
    function (this: HTMLElement) {
      return this.dataset.slot === "table-container" ? 240 : 0;
    },
  );
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLElement) {
      if (this.tagName === "TH") {
        const label = this.textContent || "selection";
        const width = widths[label] ?? 0;
        const x = this.dataset.pinnedSide === "right" ? 500 - width : 0;
        return new DOMRect(x, 0, width, 24);
      }
      return new DOMRect(0, 0, 500, 240);
    },
  );

  const { container } = render(<TableHarness />);
  const headerCells = [...container.querySelectorAll("thead th")];
  const bodyCells = [...container.querySelectorAll("tbody td")];
  expect(headerCells.map((cell) => cell.textContent)).toEqual([
    "",
    "A",
    "C",
    "操作",
  ]);
  for (const cells of [headerCells, bodyCells]) {
    expect(cells[0]?.className.split(" ")).toEqual(
      expect.arrayContaining(["sticky", "left-0"]),
    );
    expect(cells[3]?.className.split(" ")).toEqual(
      expect.arrayContaining(["sticky", "right-0"]),
    );
    expect(cells[1]?.classList.contains("sticky")).toBe(false);
    expect(cells[2]?.classList.contains("sticky")).toBe(false);
  }
  const scroller = container.querySelector<HTMLElement>(
    '[data-slot="table-container"]',
  );
  if (!scroller) throw new Error("missing table scroller");
  const overlays = () =>
    [
      ...container.querySelectorAll<HTMLSpanElement>("span[aria-hidden]"),
    ].filter((node) => node.style.zIndex === "20");
  await waitFor(() => expect(overlays()).toHaveLength(1));
  scroller.scrollLeft = 100;
  fireEvent.scroll(scroller);
  await waitFor(() => expect(overlays()).toHaveLength(2));
  expect(overlays().map((node) => node.style.height)).toEqual([
    "240px",
    "240px",
  ]);
  expect(overlays().map((node) => node.style.left)).toEqual(["30px", "403px"]);
  widths.selection = 50;
  widths.操作 = 100;
  act(() => {
    for (const notify of [...observers]) notify();
  });
  await waitFor(() => {
    expect(requireDefined(overlays()[0]).style.left).toBe("50px");
    expect(requireDefined(overlays()[1]).style.left).toBe("388px");
  });
  scroller.scrollLeft = 400;
  fireEvent.scroll(scroller);
  await waitFor(() => expect(overlays()).toHaveLength(1));
  scroller.scrollLeft = 0;
  fireEvent.scroll(scroller);
  await waitFor(() => expect(overlays()).toHaveLength(1));
});
