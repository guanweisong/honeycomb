// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
  createServerClient: vi.fn(),
  menuIndex: vi.fn(),
  postIndex: vi.fn(),
  settingIndex: vi.fn(),
  tagIndex: vi.fn(),
  tagDetail: vi.fn(),
  userDetail: vi.fn(),
}));

vi.mock("next/cache", () => ({
  cacheLife: mocks.cacheLife,
  cacheTag: mocks.cacheTag,
}));
vi.mock("@/app/trpc/server", () => ({
  createServerClient: mocks.createServerClient,
}));

import { getCachedListPageData } from "@/app/(blog)/[locale]/list/[...slug]/page.data";

describe("cached blog list page data", () => {
  beforeEach(() => {
    mocks.cacheLife.mockReset();
    mocks.cacheTag.mockReset();
    mocks.createServerClient.mockReset().mockResolvedValue({
      menu: { index: mocks.menuIndex },
      post: { index: mocks.postIndex },
      setting: { index: mocks.settingIndex },
      tag: { index: mocks.tagIndex, detail: mocks.tagDetail },
      user: { detail: mocks.userDetail },
    });
    mocks.menuIndex.mockReset().mockResolvedValue({ list: [] });
    mocks.postIndex.mockReset().mockResolvedValue({
      list: [{ id: "post-1", title: { en: "Cached title" } }],
      total: 1,
    });
    mocks.settingIndex.mockReset().mockResolvedValue({
      siteName: { en: "Honeycomb", zh: "蜂巢" },
      siteSubName: { en: "A blog", zh: "博客" },
    });
    mocks.tagIndex.mockReset().mockResolvedValue({ list: [] });
    mocks.tagDetail.mockReset().mockResolvedValue(null);
    mocks.userDetail.mockReset().mockResolvedValue(null);
  });

  it("caches URL-dependent list data without request-scoped observability IDs", async () => {
    const result = await getCachedListPageData("en", ["category"]);

    expect(mocks.cacheLife).toHaveBeenCalledTimes(2);
    expect(mocks.cacheLife).toHaveBeenCalledWith("hours");
    expect(mocks.cacheTag).toHaveBeenCalledWith("public.blog-lists");
    expect(mocks.cacheTag).toHaveBeenCalledWith("public.blog-shell");
    expect(mocks.createServerClient).toHaveBeenCalledWith({
      requestContext: { requestId: "public-list-cache-fill" },
      skipRequestObservability: true,
    });
    expect(mocks.createServerClient).toHaveBeenCalledWith({
      requestContext: { requestId: "public-metadata-cache-fill" },
      skipRequestObservability: true,
    });
    expect(mocks.postIndex).toHaveBeenCalledWith({
      status: ["PUBLISHED"],
      limit: 10,
      sortField: "createdAt",
      cursor: null,
    });
    expect(result).toMatchObject({
      kind: "content",
      siteName: "Honeycomb",
      siteSubName: "A blog",
      listHasContent: true,
      listResult: { list: [{ id: "post-1" }], total: 1 },
    });
    expect(JSON.stringify(result)).not.toContain("requestId");
  });

  it("loads a tag by ID without a paginated index query", async () => {
    const id = "a".repeat(24);
    mocks.tagDetail.mockResolvedValue({
      id,
      name: { en: "Example", zh: "示例" },
    });
    const result = await getCachedListPageData("zh", ["tags", id]);
    expect(mocks.tagDetail).toHaveBeenCalledExactlyOnceWith({ id });
    expect(mocks.tagIndex).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      kind: "content",
      typeName: "示例",
      queryParams: { tagId: id },
    });
  });

  it("localizes the same bilingual projection without mixing tag titles or site settings", async () => {
    const id = "a".repeat(24);
    mocks.tagDetail.mockResolvedValue({
      id,
      name: { en: "Example", zh: "示例" },
    });
    const zh = await getCachedListPageData("zh", ["tags", id]);
    const en = await getCachedListPageData("en", ["tags", id]);
    expect(zh).toMatchObject({
      kind: "content",
      locale: "zh",
      typeName: "示例",
      siteName: "蜂巢",
      siteSubName: "博客",
    });
    expect(en).toMatchObject({
      kind: "content",
      locale: "en",
      typeName: "Example",
      siteName: "Honeycomb",
      siteSubName: "A blog",
    });
  });

  it("prefixes a shared legacy redirect with the requested locale", async () => {
    mocks.menuIndex.mockResolvedValue({
      list: [
        { id: "category-alias", path: "old+alias", title: { zh: "旧别名" } },
      ],
    });
    await expect(
      getCachedListPageData("zh", ["category", "old+alias"]),
    ).resolves.toEqual({
      kind: "redirect",
      href: "/zh/list/category/~category-alias",
    });
    await expect(
      getCachedListPageData("en", ["category", "old+alias"]),
    ).resolves.toEqual({
      kind: "redirect",
      href: "/en/list/category/~category-alias",
    });
    expect(mocks.postIndex).not.toHaveBeenCalled();
  });

  it("does not open a database context for malformed list routes", async () => {
    await expect(getCachedListPageData("en", ["tags"])).resolves.toEqual({
      kind: "not-found",
    });
    expect(mocks.createServerClient).not.toHaveBeenCalled();
  });
});
