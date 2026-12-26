// @vitest-environment node

import { requireDefined } from "@tests/helpers/require-defined";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockRevalidatePath = vi.fn();
const mockRevalidateTag = vi.fn();
const mockBumpCacheVersion = vi.fn().mockResolvedValue(1);
const mockLoggerError = vi.fn();
const mockMetricIncrement = vi.fn();

vi.mock("next/cache", () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
  revalidateTag: (...args: unknown[]) => mockRevalidateTag(...args),
}));
vi.mock("@/lib/cache/upstash-cache", () => ({
  bumpCacheVersion: (...args: unknown[]) => mockBumpCacheVersion(...args),
}));
vi.mock("@/lib/observability/server", () => ({
  getLogger: () => ({ error: mockLoggerError }),
  getMetrics: () => ({ increment: mockMetricIncrement }),
}));

import { publicContentInvalidator } from "@/lib/cache/next-public-content-invalidator";

import { getImplicitTags } from "next/dist/server/lib/implicit-tags";
import { NEXT_CACHE_IMPLICIT_TAG_ID } from "next/dist/lib/constants";

const SITEMAP_CACHE_TAG = "public.sitemap";
const BLOG_LIST_CACHE_TAG = "public.blog-lists";
const BLOG_SHELL_CACHE_TAG = "public.blog-shell";

describe("publicContentInvalidator", () => {
  beforeEach(() => {
    mockRevalidatePath.mockReset();
    mockRevalidateTag.mockReset();
    mockBumpCacheVersion.mockReset().mockResolvedValue(1);
    mockLoggerError.mockReset();
    mockMetricIncrement.mockReset();
  });

  it("refreshes only the changed post, lists and sitemap on an article edit", async () => {
    const id = "507f1f77bcf86cd799439011";
    await publicContentInvalidator.invalidate({
      contents: [{ id, type: "post" }],
      refreshPostIndex: true,
      refreshSitemap: true,
    });

    expect(mockRevalidateTag.mock.calls).toEqual([
      [BLOG_LIST_CACHE_TAG, { expire: 0 }],
      [SITEMAP_CACHE_TAG, { expire: 0 }],
      [`public.post-detail:${id}`, { expire: 0 }],
    ]);
    expect(mockRevalidatePath.mock.calls).toEqual([
      [`/zh/archives/${id}`],
      [`/en/archives/${id}`],
    ]);
  });

  it("revalidates the complete grouped layout route", async () => {
    await publicContentInvalidator.invalidate({ refreshLayout: true });
    const [path, type] = requireDefined(mockRevalidatePath.mock.calls[0]);
    const inherited = await getImplicitTags(
      "/(blog)/[locale]/pages/[id]/page",
      "/en/pages/example",
      null,
    );
    expect(inherited.tags).toContain(
      `${NEXT_CACHE_IMPLICIT_TAG_ID}${path}/${type}`,
    );
  });

  it("deduplicates details and invalidates each requested cache layer once", async () => {
    await publicContentInvalidator.invalidate({
      contents: [
        { id: "507f1f77bcf86cd799439011", type: "post" },
        { id: "507f1f77bcf86cd799439011", type: "post" },
        { id: "507f1f77bcf86cd799439012", type: "page" },
      ],
      refreshLayout: true,
      refreshPageDetails: true,
      refreshPostDetails: true,
      refreshPostIndex: true,
      refreshSitemap: true,
    });

    expect(mockRevalidatePath.mock.calls).toEqual([
      ["/zh/archives/507f1f77bcf86cd799439011"],
      ["/en/archives/507f1f77bcf86cd799439011"],
      ["/zh/pages/507f1f77bcf86cd799439012"],
      ["/en/pages/507f1f77bcf86cd799439012"],
      ["/(blog)/[locale]", "layout"],
    ]);
    expect(mockBumpCacheVersion).toHaveBeenCalledOnce();
    expect(mockBumpCacheVersion).toHaveBeenCalledWith(
      "post.index",
      "cache:post:index:version",
    );
    expect(mockRevalidateTag.mock.calls).toEqual([
      [BLOG_LIST_CACHE_TAG, { expire: 0 }],
      [BLOG_SHELL_CACHE_TAG, { expire: 0 }],
      [SITEMAP_CACHE_TAG, { expire: 0 }],
      ["public.post-details", { expire: 0 }],
      ["public.page-details", { expire: 0 }],
      ["public.post-detail:507f1f77bcf86cd799439011", { expire: 0 }],
      ["public.page-detail:507f1f77bcf86cd799439012", { expire: 0 }],
    ]);
  });

  it("invalidates per-detail cache tags before their public paths", async () => {
    const postId = "507f1f77bcf86cd799439011";
    const pageId = "507f1f77bcf86cd799439012";

    await publicContentInvalidator.invalidate({
      contents: [
        { id: postId, type: "post" },
        { id: pageId, type: "page" },
      ],
      refreshPageDetails: true,
      refreshPostDetails: true,
    });

    expect(mockRevalidateTag.mock.calls).toEqual([
      ["public.post-details", { expire: 0 }],
      ["public.page-details", { expire: 0 }],
      [`public.post-detail:${postId}`, { expire: 0 }],
      [`public.page-detail:${pageId}`, { expire: 0 }],
    ]);
    expect(mockRevalidatePath.mock.calls).toEqual([
      [`/zh/archives/${postId}`],
      [`/en/archives/${postId}`],
      [`/zh/pages/${pageId}`],
      [`/en/pages/${pageId}`],
    ]);
  });

  it("refreshes route-derived lists with the layout cache scope", async () => {
    await publicContentInvalidator.invalidate({ refreshLayout: true });

    expect(mockRevalidatePath.mock.calls).toEqual([
      ["/(blog)/[locale]", "layout"],
    ]);
    expect(mockBumpCacheVersion).not.toHaveBeenCalled();
    expect(mockRevalidateTag.mock.calls).toEqual([
      [BLOG_LIST_CACHE_TAG, { expire: 0 }],
      [BLOG_SHELL_CACHE_TAG, { expire: 0 }],
    ]);
  });

  it("rejects arbitrary paths and invalid identifiers before side effects", async () => {
    await expect(
      publicContentInvalidator.invalidate({ contents: ["/admin"] }),
    ).rejects.toThrow();
    await expect(
      publicContentInvalidator.invalidate({
        contents: [{ id: "short", type: "page" }],
      }),
    ).rejects.toThrow();

    expect(mockRevalidatePath).not.toHaveBeenCalled();
    expect(mockBumpCacheVersion).not.toHaveBeenCalled();
    expect(mockRevalidateTag).not.toHaveBeenCalled();
  });

  it("retries the complete plan once and reports completed after recovery", async () => {
    mockBumpCacheVersion
      .mockRejectedValueOnce(new Error("temporary cache failure"))
      .mockResolvedValueOnce(2);

    await expect(
      publicContentInvalidator.invalidate({ refreshPostIndex: true }),
    ).resolves.toEqual({ state: "completed" });
    expect(mockBumpCacheVersion).toHaveBeenCalledTimes(2);
    expect(mockMetricIncrement).toHaveBeenCalledWith(
      "public-cache.invalidations.total",
      { operation: "invalidate", outcome: "completed" },
    );
    expect(mockLoggerError).not.toHaveBeenCalled();
  });

  it("returns degraded and emits only low-cardinality telemetry after two failures", async () => {
    mockBumpCacheVersion.mockRejectedValue(new Error("secret-key-value"));

    await expect(
      publicContentInvalidator.invalidate({ refreshPostIndex: true }),
    ).resolves.toEqual({ state: "degraded" });

    expect(mockBumpCacheVersion).toHaveBeenCalledTimes(2);
    expect(mockLoggerError).toHaveBeenCalledWith(
      "cache.invalidation.degraded",
      { operation: "invalidate", outcome: "degraded" },
    );
    expect(mockMetricIncrement).toHaveBeenCalledWith(
      "public-cache.invalidations.total",
      { operation: "invalidate", outcome: "degraded" },
    );
    expect(JSON.stringify(mockLoggerError.mock.calls)).not.toContain(
      "secret-key-value",
    );
  });

  it("continues all other targets when Redis version invalidation fails", async () => {
    mockBumpCacheVersion.mockRejectedValue(new Error("Redis unavailable"));

    await expect(
      publicContentInvalidator.invalidate({
        refreshPostIndex: true,
        refreshSitemap: true,
        contents: [{ id: "507f1f77bcf86cd799439011", type: "post" }],
        refreshLayout: true,
      }),
    ).resolves.toEqual({ state: "degraded" });

    expect(mockRevalidateTag.mock.calls).toEqual([
      [BLOG_LIST_CACHE_TAG, { expire: 0 }],
      [BLOG_SHELL_CACHE_TAG, { expire: 0 }],
      [SITEMAP_CACHE_TAG, { expire: 0 }],
      ["public.post-detail:507f1f77bcf86cd799439011", { expire: 0 }],
      [BLOG_LIST_CACHE_TAG, { expire: 0 }],
      [BLOG_SHELL_CACHE_TAG, { expire: 0 }],
      [SITEMAP_CACHE_TAG, { expire: 0 }],
      ["public.post-detail:507f1f77bcf86cd799439011", { expire: 0 }],
    ]);
    expect(mockRevalidatePath.mock.calls).toEqual([
      ["/zh/archives/507f1f77bcf86cd799439011"],
      ["/en/archives/507f1f77bcf86cd799439011"],
      ["/(blog)/[locale]", "layout"],
      ["/zh/archives/507f1f77bcf86cd799439011"],
      ["/en/archives/507f1f77bcf86cd799439011"],
      ["/(blog)/[locale]", "layout"],
    ]);
  });

  it("continues route revalidation after sitemap cache invalidation fails", async () => {
    mockRevalidateTag.mockImplementation((tag: string) => {
      if (tag === SITEMAP_CACHE_TAG) {
        throw new Error("sitemap tag unavailable");
      }
    });
    mockRevalidatePath.mockImplementation((path: string) => {
      if (path.startsWith("/zh/archives/"))
        throw new Error("route unavailable");
    });

    await expect(
      publicContentInvalidator.invalidate({
        contents: [
          { id: "507f1f77bcf86cd799439011", type: "post" },
          { id: "507f1f77bcf86cd799439012", type: "page" },
        ],
        refreshLayout: true,
        refreshSitemap: true,
      }),
    ).resolves.toEqual({ state: "degraded" });

    expect(mockRevalidateTag).toHaveBeenCalledTimes(10);
    expect(mockRevalidateTag).toHaveBeenCalledWith(SITEMAP_CACHE_TAG, {
      expire: 0,
    });
    expect(mockRevalidateTag).toHaveBeenCalledWith(BLOG_LIST_CACHE_TAG, {
      expire: 0,
    });
    expect(mockRevalidatePath).toHaveBeenCalledTimes(10);
    expect(mockRevalidatePath).toHaveBeenCalledWith(
      "/en/archives/507f1f77bcf86cd799439011",
    );
    expect(mockRevalidatePath).toHaveBeenCalledWith(
      "/zh/pages/507f1f77bcf86cd799439012",
    );
    expect(mockRevalidatePath).toHaveBeenCalledWith(
      "/(blog)/[locale]",
      "layout",
    );
  });

  it("invalidates inner data caches before route caches can regenerate", async () => {
    const order: string[] = [];
    mockBumpCacheVersion.mockImplementationOnce(async () => {
      order.push("post-index");
      return 2;
    });
    mockRevalidateTag.mockImplementation((tag: string) => {
      order.push(
        tag === SITEMAP_CACHE_TAG
          ? "sitemap"
          : tag === BLOG_LIST_CACHE_TAG
            ? "blog-lists"
            : tag === BLOG_SHELL_CACHE_TAG
              ? "blog-shell"
              : "detail",
      );
    });
    mockRevalidatePath.mockImplementation(() => {
      order.push("route");
    });

    await publicContentInvalidator.invalidate({
      contents: [{ id: "507f1f77bcf86cd799439011", type: "post" }],
      refreshLayout: true,
      refreshPostIndex: true,
      refreshSitemap: true,
    });

    expect(order).toEqual([
      "post-index",
      "blog-lists",
      "blog-shell",
      "sitemap",
      "detail",
      "route",
      "route",
      "route",
    ]);
  });
});
