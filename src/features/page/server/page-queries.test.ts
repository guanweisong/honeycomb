// @vitest-environment node

import { describe, expect, it } from "vitest";
import { asMockDatabase, createMockDb } from "@tests/helpers/test-utils";
import { getPage, listPages } from "@/features/page/server/page-queries";
import { PageTemplate } from "@/features/page/types/page.template";
import { SQLiteSyncDialect } from "drizzle-orm/sqlite-core";
import { PageStatus } from "@/features/page/types/page.status";
const row = {
  id: "507f1f77bcf86cd799439011",
  authorId: "author",
  version: 0,
  status: PageStatus.DRAFT,
  template: PageTemplate.DEFAULT,
  views: 0,
  createdAt: null,
  updatedAt: null,
};
describe("page relation read snapshot", () => {
  it("gets revision and translations from a single relation read", async () => {
    const fake = createMockDb();
    fake.where.mockResolvedValueOnce([{ count: 2 }]);
    fake.query.page.findMany.mockResolvedValue([
      {
        ...row,
        version: 2,
        creationToken: "private",
        creationInputHash: "private",
        author: null,
        translations: [
          { pageId: row.id, locale: "en", title: "current", content: "body" },
          { pageId: row.id, locale: "zh", title: "当前", content: "正文" },
        ],
      },
    ]);
    const result = await listPages(asMockDatabase(fake), {}, "ALL");
    expect(fake.select).toHaveBeenCalledOnce();
    expect(fake.query.page.findMany).toHaveBeenCalledOnce();
    expect(result.list).toHaveLength(1);
    expect(result.list[0]).toMatchObject({
      id: row.id,
      version: 2,
      title: { en: "current", zh: "当前" },
      content: { en: "body", zh: "正文" },
    });
    expect(result.list[0]).not.toHaveProperty("creationToken");
    expect(result.list[0]).not.toHaveProperty("creationInputHash");
  });
  it("orders and limits the visibility-constrained relation read", async () => {
    const fake = createMockDb();
    const otherId = "507f1f77bcf86cd799439012";
    fake.where.mockResolvedValueOnce([{ count: 2 }]);
    fake.query.page.findMany.mockResolvedValue(
      [otherId, row.id].map((id) => ({
        ...row,
        id,
        status: PageStatus.PUBLISHED,
        author: null,
        translations:
          id === otherId
            ? [{ pageId: id, locale: "en", title: "Partial", content: "Body" }]
            : [],
      })),
    );
    const result = await listPages(
      asMockDatabase(fake),
      { page: 3, limit: 2 },
      "PUBLISHED_ONLY",
    );
    expect(
      result.list.map(({ id, title, content }) => ({ id, title, content })),
    ).toEqual([
      { id: otherId, title: null, content: null },
      { id: row.id, title: null, content: null },
    ]);
    expect(fake.query.page.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        limit: 2,
        offset: 4,
        orderBy: expect.anything(),
      }),
    );
    expect(fake.select).toHaveBeenCalledOnce();
    const dialect = new SQLiteSyncDialect();
    expect(dialect.sqlToQuery(fake.where.mock.calls[0]?.[0]).params).toContain(
      PageStatus.PUBLISHED,
    );
    expect(
      dialect.sqlToQuery(fake.query.page.findMany.mock.calls[0]?.[0].where)
        .params,
    ).toContain(PageStatus.PUBLISHED);
  });
  it.each(["status", "template"] as const)(
    "still validates the hydrated %s enum",
    async (field) => {
      const fake = createMockDb();
      fake.where.mockResolvedValueOnce([{ count: 1 }]);
      fake.query.page.findMany.mockResolvedValue([
        {
          ...row,
          [field]: "INVALID",
          author: null,
          translations: [],
        },
      ]);
      await expect(listPages(asMockDatabase(fake), {}, "ALL")).rejects.toThrow(
        `page.${field}`,
      );
    },
  );
});

describe("localized media relations", () => {
  const zhUrl = "https://example.test/zh.png";
  const enUrl = "https://example.test/en.png";
  const content = {
    zh: `<img src="${zhUrl}"><img src="${zhUrl}">`,
    en: `<img src="${enUrl}"><img src="${zhUrl}">`,
  };
  const images = [zhUrl, enUrl].map((url, index) => ({
    id: `media-${index}`,
    url,
    key: url,
    name: "image.png",
    type: "image/png",
    size: 1,
    width: 1,
    height: 1,
    color: null,
    createdAt: null,
    updatedAt: null,
  }));
  const page = {
    id: "page-1",
    status: "PUBLISHED",
    template: "default",
    authorId: "user-1",
    createdAt: null,
    updatedAt: null,
    author: null,
  };
  const pageTranslations = [
    { pageId: page.id, locale: "en", title: "Page", content: content.en },
    { pageId: page.id, locale: "zh", title: "页面", content: content.zh },
  ];
  it("page detail loads unique images from all supported locales", async () => {
    const db = createMockDb();
    db.query.page.findFirst.mockResolvedValue({
      ...page,
      translations: pageTranslations,
    });
    db.where.mockResolvedValue([...images, ...images]);
    const result = await getPage(asMockDatabase(db), "page-1", "ALL");
    expect(
      new SQLiteSyncDialect().sqlToQuery(db.where.mock.calls[0]?.[0]).params,
    ).toEqual([zhUrl, enUrl]);
    expect(result?.imagesInContent.map(({ url }) => url)).toEqual([
      zhUrl,
      enUrl,
    ]);
  });
  it("page lists map deduplicated images from all locales", async () => {
    const db = createMockDb();
    db.query.page.findMany.mockResolvedValue([
      { ...page, translations: pageTranslations },
    ]);
    db.where
      .mockResolvedValueOnce([{ count: 1 }])
      .mockResolvedValueOnce(images);
    const result = await listPages(asMockDatabase(db), {}, "ALL");
    expect(result.list[0]?.imagesInContent.map(({ url }) => url)).toEqual([
      zhUrl,
      enUrl,
    ]);
  });
});
