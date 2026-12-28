import React from "react";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import LoadingState from "@/components/LoadingState/index";

afterEach(cleanup);

describe("LoadingState", () => {
  it("renders the default loading state", () => {
    const { container } = render(<LoadingState />);

    expect(container.querySelector("main")?.getAttribute("aria-busy")).toBe(
      "true",
    );
    expect(container.textContent).toContain("正在加载");
    expect(
      container.querySelector('[data-slot="spinner"][aria-hidden="true"]'),
    ).not.toBeNull();
  });

  it("renders a custom label", () => {
    const { container } = render(<LoadingState label="Loading" />);

    expect(container.textContent).toContain("Loading");
  });
});
