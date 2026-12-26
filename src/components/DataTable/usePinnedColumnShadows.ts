import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";

export type PinnedShadowEdge = "left" | "right";

export interface PinnedColumnShadowOverlay {
  edge: PinnedShadowEdge;
  style: CSSProperties;
}

const almostEqual = (left: number, right: number) =>
  Math.abs(left - right) < 0.5;

// CSS owns sticky positioning; measure only the continuous overflow shadows.
export function usePinnedColumnShadows(
  selectableRows: boolean,
  hasRowActions: boolean,
) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [shadowOverlays, setShadowOverlays] = useState<
    PinnedColumnShadowOverlay[]
  >([]);

  useEffect(() => {
    const element = wrapperRef.current;
    const scrollElement = element?.querySelector<HTMLElement>(
      '[data-slot="table-container"]',
    );
    if ((!selectableRows && !hasRowActions) || !element || !scrollElement) {
      setShadowOverlays((current) => (current.length ? [] : current));
      return;
    }

    const wrapper = element;
    const scroller = scrollElement;
    const leftBoundary = scroller.querySelector<HTMLTableCellElement>(
      '[data-pinned-side="left"]',
    );
    const rightBoundary = scroller.querySelector<HTMLTableCellElement>(
      '[data-pinned-side="right"]',
    );
    let active = true;

    function measureShadows() {
      if (!active) return;
      const next: PinnedColumnShadowOverlay[] = [];
      const maxScrollLeft = Math.max(
        0,
        scroller.scrollWidth - scroller.clientWidth,
      );
      const scrollLeft = Math.max(
        0,
        Math.min(scroller.scrollLeft, maxScrollLeft),
      );
      const wrapperRect = wrapper.getBoundingClientRect();
      const scrollerRect = scroller.getBoundingClientRect();

      const add = (cell: HTMLTableCellElement, edge: PinnedShadowEdge) => {
        const rect = cell.getBoundingClientRect();
        next.push({
          edge,
          style: {
            left:
              (edge === "right" ? rect.right : rect.left - 12) -
              wrapperRect.left -
              wrapper.clientLeft,
            top: scrollerRect.top - wrapperRect.top - wrapper.clientTop,
            bottom: "auto",
            height: scroller.clientHeight,
            zIndex: 20,
          },
        });
      };
      if (leftBoundary && scrollLeft > 0.5) add(leftBoundary, "right");
      if (rightBoundary && scrollLeft < maxScrollLeft - 0.5)
        add(rightBoundary, "left");

      setShadowOverlays((current) =>
        current.length === next.length &&
        next.every(
          (overlay, index) =>
            current[index]?.edge === overlay.edge &&
            (["left", "top", "height"] as const).every((property) =>
              almostEqual(
                Number(current[index]?.style[property]),
                Number(overlay.style[property]),
              ),
            ),
        )
          ? current
          : next,
      );
    }

    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(measureShadows);
    for (const element of [
      wrapper,
      scroller,
      scroller.querySelector("table"),
      leftBoundary,
      rightBoundary,
    ]) {
      if (element) observer?.observe(element);
    }
    if (!observer) window.addEventListener("resize", measureShadows);
    scroller.addEventListener("scroll", measureShadows, { passive: true });
    measureShadows();

    return () => {
      active = false;
      observer?.disconnect();
      if (!observer) window.removeEventListener("resize", measureShadows);
      scroller.removeEventListener("scroll", measureShadows);
    };
  }, [selectableRows, hasRowActions]);

  return { wrapperRef, shadowOverlays };
}
