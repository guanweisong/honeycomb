// @vitest-environment node

import { describe, expect, it } from "vitest";
import { SQLiteSyncDialect } from "drizzle-orm/sqlite-core";
import {
  listPublishedPageSitemapEntries,
  countPublishedPages,
} from "@/features/page/server/page-queries";
import {
  listPublishedPostSitemapEntries,
  countPublishedPosts,
} from "@/features/post/server/post-queries";
import { PostStatus } from "@/features/post/types/post.status";
import { PageStatus } from "@/features/page/types/page.status";
import * as schema from "@/lib/db/schema";
import { asMockDatabase, createMockDb } from "@tests/helpers/test-utils";

const dialect = new SQLiteSyncDialect();
describe.each([
  {
    name: "page" as const,
    list: listPublishedPageSitemapEntries,
    count: countPublishedPages,
    status: PageStatus.PUBLISHED,
    table: schema.page,
  },
  {
    name: "post" as const,
    list: listPublishedPostSitemapEntries,
    count: countPublishedPosts,
    status: PostStatus.PUBLISHED,
    table: schema.post,
  },
])(
  "published $name sitemap projection",
  ({ name, list, count, status, table }) => {
    it("reads only stable ordered ID/timestamp rows for the requested batch", async () => {
      const db = createMockDb();
      const rows = [{ id: name, updatedAt: null }];
      db.offset.mockResolvedValue(rows);
      expect(await list(asMockDatabase(db), 2, 100)).toEqual(rows);
      expect(db.select).toHaveBeenCalledExactlyOnceWith({
        id: table.id,
        updatedAt: table.updatedAt,
      });
      expect(db.limit).toHaveBeenCalledWith(100);
      expect(db.offset).toHaveBeenCalledWith(100);
      expect(dialect.sqlToQuery(db.where.mock.calls[0]?.[0]).params).toEqual([
        status,
      ]);
      expect(db.orderBy.mock.calls[0]).toHaveLength(2);
      expect(db.query[name].findMany).not.toHaveBeenCalled();
    });
    it("counts published rows without loading an item or relations", async () => {
      const db = createMockDb();
      db.where.mockResolvedValue([{ count: "201" }]);
      expect(await count(asMockDatabase(db))).toBe(201);
      expect(db.select).toHaveBeenCalledOnce();
      expect(Object.keys(db.select.mock.calls[0]?.[0])).toEqual(["count"]);
      expect(dialect.sqlToQuery(db.where.mock.calls[0]?.[0]).params).toEqual([
        status,
      ]);
      expect(db.query[name].findMany).not.toHaveBeenCalled();
      expect(db.limit).not.toHaveBeenCalled();
    });
  },
);
