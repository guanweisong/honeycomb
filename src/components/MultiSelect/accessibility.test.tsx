import { useState } from "react";
import { fireEvent, render, waitFor, cleanup } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MultiSelect } from "@/components/MultiSelect";

afterEach(cleanup);

it("provides menu checkbox semantics, preserves multiple selections and returns keyboard focus", async () => {
  const onChange = vi.fn();
  function Harness() {
    const [value, setValue] = useState(["one"]);
    return (
      <MultiSelect
        trigger={<button>筛选</button>}
        value={value}
        onChange={(next) => {
          setValue(next);
          onChange(next);
        }}
        options={[
          { label: "一", value: "one" },
          { label: "二", value: "two" },
          { label: "禁用", value: "disabled", disabled: true },
        ]}
      />
    );
  }

  const { getByRole, queryByRole } = render(<Harness />);
  const trigger = getByRole("button", { name: "筛选" });
  trigger.focus();
  fireEvent.keyDown(trigger, { key: "Enter" });
  const first = await waitFor(() =>
    getByRole("menuitemcheckbox", { name: "一" }),
  );
  const second = getByRole("menuitemcheckbox", { name: "二" });
  const disabled = getByRole("menuitemcheckbox", { name: "禁用" });
  expect(first.getAttribute("aria-checked")).toBe("true");
  expect(second.getAttribute("aria-checked")).toBe("false");
  expect(disabled.getAttribute("aria-disabled")).toBe("true");
  expect(first.querySelector("button, input, [role=checkbox]")).toBeNull();

  fireEvent.click(second);
  expect(onChange).toHaveBeenLastCalledWith(["one", "two"]);
  expect(second.getAttribute("aria-checked")).toBe("true");
  expect(queryByRole("menu")).not.toBeNull();
  fireEvent.click(first);
  expect(onChange).toHaveBeenLastCalledWith(["two"]);
  expect(first.getAttribute("aria-checked")).toBe("false");
  fireEvent.click(disabled);
  expect(onChange).toHaveBeenCalledTimes(2);
  fireEvent.keyDown(getByRole("menu"), { key: "Escape" });
  await waitFor(() => expect(queryByRole("menu")).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(trigger));
});
