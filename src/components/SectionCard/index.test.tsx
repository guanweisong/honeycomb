import React from "react";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import Card from "@/components/SectionCard";

afterEach(cleanup);

describe("Card", () => {
  it("renders the title and content inside the card structure", () => {
    const { container } = render(
      <Card title="相关文章">
        <p data-testid="content">内容</p>
      </Card>,
    );

    expect(container.querySelector("h2")?.textContent).toBe("相关文章");
    expect(
      container.querySelector('[data-testid="content"]')?.textContent,
    ).toBe("内容");
    expect(container.firstElementChild?.className).toContain("my-5");
  });

  it("preserves complex child elements without changing their props", () => {
    const { container } = render(
      <Card title="评论">
        <button type="button" disabled>
          提交
        </button>
      </Card>,
    );

    const button = container.querySelector("button");
    expect(button?.textContent).toBe("提交");
    expect(button?.disabled).toBe(true);
  });
});
