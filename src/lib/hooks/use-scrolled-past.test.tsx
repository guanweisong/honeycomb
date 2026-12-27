import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useScrolledPast } from "@/lib/hooks/use-scrolled-past";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("reads initial scroll position and changes only beyond the strict threshold", () => {
  const scrollY = vi.spyOn(window, "scrollY", "get").mockReturnValue(101);
  const { result } = renderHook(() => useScrolledPast(100));
  expect(result.current).toBe(true);
  for (const [position, visible] of [
    [100, "false"],
    [99, "false"],
    [101, "true"],
  ] as const) {
    scrollY.mockReturnValue(position);
    act(() => window.dispatchEvent(new Event("scroll")));
    expect(result.current).toBe(visible === "true");
  }
});

it("rechecks changed thresholds and removes each passive subscription", () => {
  vi.spyOn(window, "scrollY", "get").mockReturnValue(150);
  const add = vi.spyOn(window, "addEventListener");
  const remove = vi.spyOn(window, "removeEventListener");
  const { result, rerender, unmount } = renderHook(
    ({ threshold }) => useScrolledPast(threshold),
    { initialProps: { threshold: 100 } },
  );
  const first = add.mock.calls.find(([event]) => event === "scroll");
  expect(first).toEqual(["scroll", expect.any(Function), { passive: true }]);
  expect(result.current).toBe(true);
  rerender({ threshold: 200 });
  expect(result.current).toBe(false);
  expect(remove).toHaveBeenCalledWith("scroll", first?.[1]);
  const second = add.mock.calls.filter(([event]) => event === "scroll")[1];
  unmount();
  expect(remove).toHaveBeenCalledWith("scroll", second?.[1]);
  expect(
    remove.mock.calls.filter(([event]) => event === "scroll"),
  ).toHaveLength(2);
});
