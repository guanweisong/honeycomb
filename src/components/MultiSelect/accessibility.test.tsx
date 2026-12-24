import { act } from "react";
import { createRoot } from "react-dom/client";
import { waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { MultiSelect } from "@/components/MultiSelect/index";
it("uses the official checked CommandItem without nested interactive controls, and toggles once", async () => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const scroll = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = () => {};
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const onChange = vi.fn();
  try {
    await act(async () =>
      root.render(
        <MultiSelect
          trigger={<button>筛选</button>}
          value={["one"]}
          onChange={onChange}
          options={[
            { label: "一", value: "one" },
            { label: "二", value: "two" },
            { label: "禁用", value: "disabled", disabled: true },
          ]}
        />,
      ),
    );
    await act(async () => container.querySelector("button")?.click());
    const selected = document.body.querySelector<HTMLElement>(
      '[role="option"][data-value="one"]',
    );
    const second = document.body.querySelector<HTMLElement>(
      '[role="option"][data-value="two"]',
    );
    const disabled = document.body.querySelector<HTMLElement>(
      '[role="option"][data-value="disabled"]',
    );
    expect(selected?.getAttribute("data-checked")).toBe("true");
    expect(selected?.getAttribute("aria-label")).toBe("一（已选中）");
    expect(second?.getAttribute("data-checked")).toBe("false");
    expect(second?.getAttribute("aria-label")).toBe("二（未选中）");
    expect(
      document.querySelector('[role="option"] [role="checkbox"]'),
    ).toBeNull();
    await act(async () => selected?.click());
    expect(onChange.mock.calls).toEqual([[[]]]);
    await act(async () => second?.click());
    expect(onChange.mock.calls).toEqual([[[]], [["one", "two"]]]);
    expect(disabled?.getAttribute("aria-disabled")).toBe("true");
    await act(async () => disabled?.click());
    expect(onChange).toHaveBeenCalledTimes(2);
  } finally {
    await act(async () => root.unmount());
    container.remove();
    Element.prototype.scrollIntoView = scroll;
    vi.unstubAllGlobals();
  }
});

it("preserves externally controlled openness and returns keyboard dismissal to the owner", async () => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const scroll = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = () => {};
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const onOpenChange = vi.fn();
  const render = (open: boolean) =>
    root.render(
      <MultiSelect
        open={open}
        onOpenChange={onOpenChange}
        trigger={<button>筛选</button>}
        options={[{ label: "一", value: "one" }]}
      />,
    );
  try {
    await act(async () => render(false));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    await act(async () => container.querySelector("button")?.click());
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
    // The controlled owner, not the component, decides when to show it.
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    await act(async () => render(true));
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    await act(async () =>
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      ),
    );
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    await act(async () => render(false));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    await waitFor(() =>
      expect(document.activeElement).toBe(container.querySelector("button")),
    );
  } finally {
    await act(async () => root.unmount());
    container.remove();
    Element.prototype.scrollIntoView = scroll;
    vi.unstubAllGlobals();
  }
});
