import { act, fireEvent, render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { LoadingButton } from ".";

it("shows a decorative shadcn spinner and locks the native button while controlled loading is active", () => {
  const action = vi.fn();
  const { getByRole, rerender } = render(
    <LoadingButton
      loading={true}
      disabled={false}
      onClick={action}
      loadingLabel="保存中"
    >
      保存
    </LoadingButton>,
  );
  const button = getByRole("button", { name: "保存中" }) as HTMLButtonElement;
  expect(button.disabled).toBe(true);
  expect(button.getAttribute("aria-busy")).toBe("true");
  expect(
    button.querySelector(
      '[data-slot="spinner"][data-icon="inline-start"][aria-hidden="true"]',
    ),
  ).not.toBeNull();
  fireEvent.click(button);
  expect(action).not.toHaveBeenCalled();
  rerender(
    <LoadingButton loading={false} onClick={action}>
      保存
    </LoadingButton>,
  );
  expect(button.disabled).toBe(false);
  expect(button.querySelector('[data-slot="spinner"]')).toBeNull();
  fireEvent.click(button);
  expect(action).toHaveBeenCalledOnce();
});

it("indicates only the button whose promise is pending and releases it after settlement", async () => {
  const pending = Promise.withResolvers<void>();
  const action = vi.fn(() => pending.promise);
  const other = vi.fn();
  const { getByRole } = render(
    <>
      <LoadingButton onClick={action}>更新</LoadingButton>
      <LoadingButton onClick={other}>发布</LoadingButton>
    </>,
  );
  const button = getByRole("button", { name: "更新" }) as HTMLButtonElement;
  const sibling = getByRole("button", { name: "发布" }) as HTMLButtonElement;
  fireEvent.click(button);
  expect(button.disabled).toBe(true);
  expect(sibling.disabled).toBe(false);
  fireEvent.click(button);
  expect(action).toHaveBeenCalledOnce();
  await act(async () => pending.resolve());
  expect(button.disabled).toBe(false);
});

it("guards a controlled asynchronous click before its owner has rendered loading", async () => {
  const pending = Promise.withResolvers<void>();
  const action = vi.fn(() => pending.promise);
  const { getByRole } = render(
    <LoadingButton loading={false} onClick={action}>
      重试
    </LoadingButton>,
  );
  const button = getByRole("button", { name: "重试" });
  fireEvent.click(button);
  fireEvent.click(button);
  expect(action).toHaveBeenCalledOnce();
  await act(async () => pending.resolve());
  fireEvent.click(button);
  expect(action).toHaveBeenCalledTimes(2);
});
