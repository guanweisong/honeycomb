// @vitest-environment node

import { describe, expect, it, vi } from "vitest";
import { getLocalizedDetailStaticParams } from "./detail-static-params";

describe("detail prerender samples", () => {
  it("selects only the latest published ID for both languages", async () => {
    const list = vi.fn(async (_page: number, limit: number) =>
      [{ id: "newest" }, { id: "older" }].slice(0, limit),
    );

    const params = await getLocalizedDetailStaticParams(list);
    expect(params).toEqual([
      { locale: "zh", id: "newest" },
      { locale: "en", id: "newest" },
    ]);
    expect(list).toHaveBeenCalledExactlyOnceWith(1, 1);
  });

  it("preserves nonempty not-found samples when no content is published", async () => {
    const list = vi.fn(async () => []);
    const params = await getLocalizedDetailStaticParams(list);
    expect(params).toEqual([
      { locale: "zh", id: "__no-published-detail__" },
      { locale: "en", id: "__no-published-detail__" },
    ]);
  });
});
