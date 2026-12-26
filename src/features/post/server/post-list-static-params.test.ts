// @vitest-environment node

import { describe, expect, it } from "vitest";
import { SQLiteSyncDialect } from "drizzle-orm/sqlite-core";
import { listPublishedPostListFilterIds } from "@/features/post/server/post-queries";
import { PostStatus } from "@/features/post/types/post.status";
import * as schema from "@/lib/db/schema";
import { asMockDatabase, createMockDb } from "@tests/helpers/test-utils";

const dialect = new SQLiteSyncDialect();

describe("published post list static parameter projection", () => {
  it("returns at most one ordered author and tag ID from published posts only", async () => {
    const db = createMockDb();
    db.groupBy
      .mockReturnValueOnce(
        Object.assign(
          Promise.resolve([{ id: "published-author" }, { id: "older-author" }]),
          { orderBy: db.orderBy },
        ),
      )
      .mockReturnValueOnce(
        Object.assign(
          Promise.resolve([{ id: "published-tag" }, { id: "older-tag" }]),
          { orderBy: db.orderBy },
        ),
      );
    db.limit
      .mockResolvedValueOnce([{ id: "published-author" }])
      .mockResolvedValueOnce([{ id: "published-tag" }]);

    await expect(
      listPublishedPostListFilterIds(asMockDatabase(db)),
    ).resolves.toEqual({
      authorIds: ["published-author"],
      tagIds: ["published-tag"],
    });

    expect(db.select).toHaveBeenNthCalledWith(1, {
      id: schema.post.authorId,
    });
    expect(db.select).toHaveBeenNthCalledWith(2, {
      id: schema.postTag.tagId,
    });
    expect(db.from).toHaveBeenNthCalledWith(1, schema.post);
    expect(db.from).toHaveBeenNthCalledWith(2, schema.postTag);
    expect(db.where).toHaveBeenCalledTimes(2);
    expect(dialect.sqlToQuery(db.where.mock.calls[0]?.[0]).params).toEqual([
      PostStatus.PUBLISHED,
    ]);
    expect(dialect.sqlToQuery(db.where.mock.calls[1]?.[0]).params).toEqual([
      PostStatus.PUBLISHED,
    ]);
    expect(db.groupBy).toHaveBeenNthCalledWith(1, schema.post.authorId);
    expect(db.groupBy).toHaveBeenNthCalledWith(2, schema.postTag.tagId);
    expect(db.orderBy).toHaveBeenCalledTimes(2);
    expect(db.limit).toHaveBeenNthCalledWith(1, 1);
    expect(db.limit).toHaveBeenNthCalledWith(2, 1);
    expect(db.query.post.findMany).not.toHaveBeenCalled();
  });
});
