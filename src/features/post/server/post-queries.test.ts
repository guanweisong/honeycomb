// @vitest-environment node

import { PostStatus } from "@/features/post/types/post.status";
import * as tools from "@/lib/db/query/query-builders";
import * as schema from "@/lib/db/schema";
import { createPostFixture } from "@tests/helpers/post-fixtures";
import {
  asMockDatabase,
  createMockDb,
  resetMockDb,
} from "@tests/helpers/test-utils";
import { sql } from "drizzle-orm";
import { SQLiteSyncDialect } from "drizzle-orm/sqlite-core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getPost, listPosts } from "@/features/post/server/post-queries";

const mockDb = createMockDb();
const dialect = new SQLiteSyncDialect();
const first = "507f1f77bcf86cd799439011";
const second = "507f1f77bcf86cd799439012";
function relation(id: string) {
  return {
    ...createPostFixture({ id, version: 3 }),
    creationToken: "private",
    creationInputHash: "private",
    translations: [
      { postId: id, locale: "en", title: "current", content: "current body" },
      { postId: id, locale: "zh", title: "当前", content: "当前正文" },
    ],
    author: null,
    category: null,
    cover: null,
    postTags: [],
  };
}
function prepareList() {
  mockDb.where.mockResolvedValueOnce([{ count: "2" }]);
  mockDb.query.post.findMany.mockResolvedValue([
    relation(second),
    relation(first),
  ]);
}

describe("ordered post relation query", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    resetMockDb(mockDb);
    vi.spyOn(tools, "buildDrizzleWhere").mockReturnValue(undefined);
    vi.spyOn(tools, "buildDrizzleOrderBy").mockReturnValue(
      sql`created_at desc`,
    );
  });

  it("loads ordered paginated metadata and relations in one selection", async () => {
    prepareList();
    const result = await listPosts(
      asMockDatabase(mockDb),
      {
        page: 2,
        limit: 5,
        sortField: "createdAt",
        sortOrder: "desc",
      },
      "PUBLISHED_ONLY",
    );
    expect(mockDb.select).toHaveBeenCalledOnce();
    expect(mockDb.query.post.findMany).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        limit: 5,
        offset: 5,
        orderBy: expect.anything(),
      }),
    );
    expect(tools.buildDrizzleOrderBy).toHaveBeenCalledWith(
      schema.post,
      "createdAt",
      "desc",
      "createdAt",
    );
    expect(result.total).toBe(2);
    expect(result.list.map((post) => post.id)).toEqual([second, first]);
    expect(result.list[0]).toMatchObject({
      version: 3,
      title: { en: "current", zh: "当前" },
    });
    expect(result.list[0]).not.toHaveProperty("creationToken");
    expect(result.list[0]).not.toHaveProperty("creationInputHash");
    expect(
      dialect.sqlToQuery(mockDb.where.mock.calls[0]?.[0]).params,
    ).toContain(PostStatus.PUBLISHED);
    expect(
      dialect.sqlToQuery(mockDb.query.post.findMany.mock.calls[0]?.[0].where)
        .params,
    ).toContain(PostStatus.PUBLISHED);
  });

  it("reads the authoritative detail snapshot without a redundant preflight", async () => {
    mockDb.query.post.findMany.mockResolvedValue([relation(first)]);
    const result = await getPost(
      asMockDatabase(mockDb),
      first,
      "PUBLISHED_ONLY",
    );
    expect(mockDb.select).not.toHaveBeenCalled();
    expect(mockDb.query.post.findMany).toHaveBeenCalledOnce();
    expect(result).toMatchObject({
      id: first,
      version: 3,
      content: { en: "current body", zh: "当前正文" },
      imagesInContent: [],
    });
    expect(result).not.toHaveProperty("creationToken");
    expect(
      dialect.sqlToQuery(mockDb.query.post.findMany.mock.calls[0]?.[0].where)
        .params,
    ).toContain(PostStatus.PUBLISHED);
  });

  it("keeps the count distinct from the visibility-filtered relation result", async () => {
    prepareList();
    mockDb.query.post.findMany.mockResolvedValue([relation(first)]);
    const result = await listPosts(
      asMockDatabase(mockDb),
      {},
      "PUBLISHED_ONLY",
    );
    expect(result.list.map((post) => post.id)).toEqual([first]);
    expect(result.total).toBe(2);
    mockDb.query.post.findMany.mockResolvedValue([]);
    expect(
      await getPost(asMockDatabase(mockDb), second, "PUBLISHED_ONLY"),
    ).toBeNull();
  });

  it("applies category descendants and author filters", async () => {
    prepareList();
    mockDb.all.mockResolvedValue([{ id: first }, { id: second }]);
    await listPosts(
      asMockDatabase(mockDb),
      { categoryId: first, authorId: "author" },
      "ALL",
    );
    const params = dialect.sqlToQuery(mockDb.where.mock.calls[0]?.[0]).params;
    expect(params).toEqual([first, second, "author"]);
    expect(mockDb.all).toHaveBeenCalledOnce();
  });

  it("returns empty when a tag has no matching IDs", async () => {
    mockDb.query.post.findMany.mockResolvedValue([]);
    mockDb.where.mockResolvedValueOnce([{ count: 0 }]);
    expect(
      await listPosts(
        asMockDatabase(mockDb),
        { tagId: first },
        "PUBLISHED_ONLY",
      ),
    ).toEqual({ list: [], total: 0 });
    const filter = dialect.sqlToQuery(mockDb.where.mock.calls[0]?.[0]);
    expect(filter.sql).toContain("exists");
    expect(filter.params).toEqual([PostStatus.PUBLISHED, first]);
    expect(mockDb.query.post.findMany).toHaveBeenCalledOnce();
  });
  it.each(["status", "type"] as const)(
    "still validates the hydrated %s enum",
    async (field) => {
      prepareList();
      mockDb.query.post.findMany.mockResolvedValue([
        { ...relation(first), [field]: "INVALID" },
      ]);
      await expect(
        listPosts(asMockDatabase(mockDb), {}, "ALL"),
      ).rejects.toThrow();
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
  it("projects cover and unique localized body media without leaking row fields", async () => {
    const db = createMockDb();
    const post = createPostFixture({ content });
    const cover = {
      ...images[0],
      id: "cover-legacy",
      type: "video/mp4",
      width: null,
      height: null,
      createdAt: "legacy-date",
    };
    const lastZhImage = {
      ...images[0],
      id: "media-zh-latest",
      color: "#123456",
    };
    db.query.post.findMany.mockResolvedValue([
      {
        ...post,
        cover: { ...cover, privateField: "not public" },
        translations: [
          {
            postId: post.id,
            locale: "en",
            title: null,
            content: content.en,
            excerpt: null,
            galleryLocation: null,
            quoteAuthor: null,
            quoteContent: null,
          },
          {
            postId: post.id,
            locale: "zh",
            title: null,
            content: content.zh,
            excerpt: null,
            galleryLocation: null,
            quoteAuthor: null,
            quoteContent: null,
          },
        ],
        postTags: [],
      },
    ]);
    db.where.mockResolvedValueOnce([
      ...images,
      { ...lastZhImage, privateField: "not public" },
    ]);
    const result = await getPost(asMockDatabase(db), "post-1", "ALL");
    const query = new SQLiteSyncDialect().sqlToQuery(
      db.where.mock.calls[0]?.[0],
    );
    expect(query.params).toEqual([zhUrl, enUrl]);
    expect(result?.cover).toEqual(cover);
    // Keep first URL position, last row wins, and strip fields outside the
    // shared media read contract while preserving nullable/legacy values.
    expect(result?.imagesInContent).toEqual([lastZhImage, images[1]]);
  });

  it.each(["cover", "body"] as const)(
    "rejects malformed %s media using the shared read contract",
    async (target) => {
      const db = createMockDb();
      const malformed = { ...images[0], size: "not a number" };
      db.query.post.findMany.mockResolvedValue([
        {
          ...relation(first),
          cover: target === "cover" ? malformed : images[0],
          translations: [{ postId: first, locale: "en", content: content.en }],
        },
      ]);
      db.where.mockResolvedValueOnce(target === "body" ? [malformed] : images);
      await expect(
        getPost(asMockDatabase(db), first, "PUBLISHED_ONLY"),
      ).rejects.toMatchObject({
        issues: [
          expect.objectContaining({ path: ["size"], code: "invalid_type" }),
        ],
      });
    },
  );

  it("post detail preserves every localized media URL across bounded SQL reads", async () => {
    const db = createMockDb();
    const urls = Array.from(
      { length: 1001 },
      (_, index) => `https://cdn.test/${index}.png`,
    );
    const rows = urls.map((url, index) => ({
      ...images[0],
      id: `media-${index}`,
      url,
    }));
    db.query.post.findMany.mockResolvedValue([
      {
        ...relation(first),
        translations: [
          {
            postId: first,
            locale: "en",
            title: "Images",
            content: urls.map((url) => `<img src="${url}">`).join(""),
          },
        ],
      },
    ]);
    db.where
      .mockResolvedValueOnce(rows.slice(0, 500))
      .mockResolvedValueOnce(rows.slice(500, 1000))
      .mockResolvedValueOnce(rows.slice(1000));
    const result = await getPost(asMockDatabase(db), first, "PUBLISHED_ONLY");
    const batches = db.where.mock.calls.map(
      ([where]) => dialect.sqlToQuery(where).params,
    );
    expect(batches.map((batch) => batch.length)).toEqual([500, 500, 1]);
    expect(batches.flat()).toEqual(urls);
    expect(result?.imagesInContent.map(({ url }) => url)).toEqual(urls);
  });
});
