import { render, screen, fireEvent } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { LocalDraftPrompt } from "./LocalDraftPrompt";

it("uses a status alert without losing draft recovery actions", () => {
  const restore = vi.fn();
  const discard = vi.fn();
  const { rerender } = render(
    <LocalDraftPrompt
      pending={{ savedAt: 1 }}
      restore={restore}
      discard={discard}
    />,
  );
  expect(screen.getByRole("status").getAttribute("data-slot")).toBe("alert");
  fireEvent.click(screen.getByRole("button", { name: "恢复草稿" }));
  fireEvent.click(screen.getByRole("button", { name: "丢弃草稿" }));
  expect(restore).toHaveBeenCalledOnce();
  expect(discard).toHaveBeenCalledOnce();
  rerender(
    <LocalDraftPrompt pending={null} restore={restore} discard={discard} />,
  );
  expect(screen.queryByRole("status")).toBeNull();
});
