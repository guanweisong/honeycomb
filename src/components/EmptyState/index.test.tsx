import React from "react";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { EmptyState } from ".";

afterEach(cleanup);

describe("EmptyState", () => {
  it("renders the empty-state title with centered spacing", () => {
    const { container } = render(
      <EmptyState title="没有内容" className="py-20" />,
    );

    expect(container.textContent).toBe("没有内容");
    expect(container.firstElementChild?.className).toContain("text-center");
    expect(container.firstElementChild?.className).toContain("py-20");
    expect(
      container.querySelector('[role="status"][data-slot="empty"]'),
    ).not.toBeNull();
  });
});
