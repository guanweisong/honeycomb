// @vitest-environment node
import type { Client } from "@libsql/client/node";
import {
  createTestDatabaseSnapshot,
  withTestDatabase,
  applyTestSqlMigrations,
} from "@tests/helpers/local-test-database";
import { drizzle } from "drizzle-orm/libsql";
import { beforeAll, describe, expect, it, vi } from "vitest";
import * as schema from "@/lib/db/schema";
import type { Database } from "@/lib/db/db";
import { TagType } from "@/features/tag/types/tag.type";
import { createMediaRepository } from "@/features/media/server/media-repository";
import { destroyMedia } from "@/features/media/server/media-delete";
import { destroyTags } from "@/features/tag/server/tag-commands";
import { UserLevel } from "@/features/user/types/user.level";
import { MultiLangEnum } from "@/lib/i18n/i18n";
import { UserStatus } from "@/features/user/types/user.status";

vi.mock("@/lib/observability/server", () => ({
  observeDbOperation: (
    _name: string,
    _kind: string,
    operation: () => unknown,
  ) => operation(),
}));
vi.mock("@/env/client", () => ({
  clientEnv: { NEXT_PUBLIC_ASSET_URL: "https://assets.example.test" },
}));

let snapshot: Uint8Array;
beforeAll(async () => {
  snapshot = await createTestDatabaseSnapshot(async (client) => {
    await applyTestSqlMigrations(client);
    const db = drizzle(client, { schema });
    await db.insert(schema.user).values({
      id: "author",
      name: "Author",
      email: "author@example.test",
      level: UserLevel.ADMIN,
      status: UserStatus.ENABLE,
    });
    await db
      .insert(schema.category)
      .values({ id: "category", path: "category" });
    await db.insert(schema.media).values(
      ["cover", "other-cover"].map((id) => ({
        id,
        key: `${id}.jpg`,
        name: id,
        size: 1,
        type: "image/jpeg",
        url: `https://assets.example.test/${id}.jpg`,
      })),
    );
    await db.insert(schema.post).values(
      [
        { id: "affected", coverId: "cover" },
        { id: "also-affected", coverId: "cover" },
        { id: "unaffected", coverId: "other-cover" },
      ].map((post) => ({
        ...post,
        authorId: "author",
        categoryId: "category",
        version: 7,
        updatedAt: "2020-01-01T00:00:00.000Z",
      })),
    );
    await db
      .insert(schema.tag)
      .values(["a", "b", "keep"].map((id) => ({ id })));
    await db.insert(schema.postTag).values([
      { postId: "affected", tagId: "a", type: TagType.ACTOR },
      { postId: "affected", tagId: "a", type: TagType.DIRECTOR },
      { postId: "affected", tagId: "b", type: TagType.ACTOR },
      { postId: "also-affected", tagId: "b", type: TagType.ACTOR },
      { postId: "unaffected", tagId: "keep", type: TagType.ACTOR },
    ]);
  });
});
async function withDatabase(
  run: (
    db: ReturnType<typeof drizzle<typeof schema>>,
    client: Client,
  ) => Promise<void>,
) {
  return withTestDatabase(async (client) => {
    await run(drizzle(client, { schema }), client);
  }, snapshot);
}
const invalidator = () => ({
  invalidate: vi.fn().mockResolvedValue({ state: "completed" as const }),
});
async function versions(db: Database) {
  const rows = await db.select().from(schema.post);
  expect(
    rows.every((row) => row.updatedAt === "2020-01-01T00:00:00.000Z"),
  ).toBe(true);
  return Object.fromEntries(rows.map(({ id, version }) => [id, version]));
}
const original = { affected: 7, "also-affected": 7, unaffected: 7 };

describe("media deletion outcomes and related post versions", () => {
  it("rejects known cover references before storage and preserves all post versions", () =>
    withDatabase(async (db) => {
      const cache = invalidator();
      const storage = { deleteObjects: vi.fn(), headObject: vi.fn() };
      await expect(
        destroyMedia(
          createMediaRepository(db),
          storage,
          ["cover"],
          cache,
          "author",
          true,
        ),
      ).rejects.toMatchObject({ code: "CONFLICT" });
      expect(await versions(db)).toEqual(original);
      const posts = await db.select().from(schema.post);
      expect(
        posts
          .filter((post) => post.id !== "unaffected")
          .every((post) => post.coverId === "cover"),
      ).toBe(true);
      expect(await db.select().from(schema.media)).toHaveLength(2);
      expect(storage.deleteObjects).not.toHaveBeenCalled();
      expect(storage.headObject).not.toHaveBeenCalled();
      expect(cache.invalidate).not.toHaveBeenCalled();
    }));
  it("finds embedded references beyond the first batch and never reaches storage", () =>
    withDatabase(async (db) => {
      await db.insert(schema.media).values({
        id: "embedded",
        key: "embedded.jpg",
        name: "embedded",
        size: 1,
        type: "image/jpeg",
        url: "https://assets.example.test/embedded.jpg",
      });
      const ids = Array.from(
        { length: 70 },
        (_, index) => `page-${index.toString().padStart(2, "0")}`,
      );
      await db
        .insert(schema.page)
        .values(ids.map((id) => ({ id, authorId: "author" })));
      await db.insert(schema.pageTranslation).values(
        ids.map((pageId, index) => ({
          pageId,
          locale: MultiLangEnum.En,
          title: "fixture",
          content:
            index === ids.length - 1
              ? '<img src="https://assets.example.test/embedded.jpg">'
              : "<p>no image</p>",
        })),
      );
      const storage = { deleteObjects: vi.fn(), headObject: vi.fn() };
      await expect(
        destroyMedia(
          createMediaRepository(db),
          storage,
          ["embedded"],
          invalidator(),
          "author",
          true,
        ),
      ).rejects.toMatchObject({ code: "CONFLICT" });
      expect(storage.deleteObjects).not.toHaveBeenCalled();
    }));
  it("preserves ordinary row and unrelated covers after storage success and database rollback", () =>
    withDatabase(async (db, client) => {
      await db.insert(schema.media).values({
        id: "unused",
        key: "unused.jpg",
        name: "unused",
        size: 1,
        type: "image/jpeg",
        url: "https://assets.example.test/unused.jpg",
      });
      await client.execute(
        "CREATE TRIGGER reject_media_delete BEFORE DELETE ON media BEGIN SELECT RAISE(ABORT, 'test deletion rejected'); END",
      );
      const cache = invalidator();
      const storage = {
        deleteObjects: vi.fn().mockResolvedValue(undefined),
        headObject: vi.fn().mockResolvedValue(null),
      };
      await expect(
        destroyMedia(
          createMediaRepository(db),
          storage,
          ["unused"],
          cache,
          "author",
          true,
        ),
      ).rejects.toThrow("删除结果无法确认");
      expect(await versions(db)).toEqual(original);
      expect(
        (await db.select().from(schema.post)).find(
          (row) => row.id === "affected",
        )?.coverId,
      ).toBe("cover");
      expect(
        (await db.select().from(schema.media)).find(
          (row) => row.id === "unused",
        ),
      ).toMatchObject({
        key: "unused.jpg",
      });
      expect(storage.deleteObjects).toHaveBeenCalledExactlyOnceWith(
        ["unused.jpg"],
        expect.any(AbortSignal),
      );
      expect(cache.invalidate).not.toHaveBeenCalled();
    }));
  it("does not repeat storage deletion when row deletion commits but acknowledgement is lost", () =>
    withDatabase(async (db) => {
      await db.insert(schema.media).values({
        id: "unused",
        key: "unused.jpg",
        name: "unused",
        size: 1,
        type: "image/jpeg",
        url: "https://assets.example.test/unused.jpg",
      });
      const repository = createMediaRepository(db);
      const cache = invalidator();
      const storage = {
        deleteObjects: vi.fn().mockResolvedValue(undefined),
        headObject: vi.fn().mockResolvedValue(null),
      };
      await expect(
        destroyMedia(
          {
            ...repository,
            deleteWithStorage: async (
              ...args: Parameters<typeof repository.deleteWithStorage>
            ) => {
              await repository.deleteWithStorage(...args);
              throw new Error("response lost");
            },
          },
          storage,
          ["unused"],
          cache,
          "author",
          true,
        ),
      ).rejects.toThrow("删除结果无法确认");
      expect(await versions(db)).toEqual(original);
      expect(cache.invalidate).not.toHaveBeenCalled();
      expect(
        (await db.select().from(schema.media)).find(
          (row) => row.id === "unused",
        ),
      ).toBeUndefined();
      await expect(
        destroyMedia(repository, storage, ["unused"], cache, "author", true),
      ).resolves.toEqual({ success: true, publicSync: "completed" });
      expect(await versions(db)).toEqual(original);
      expect(storage.deleteObjects).toHaveBeenCalledTimes(1);
      expect(cache.invalidate).toHaveBeenCalledTimes(1);
    }));
});

const advanced = { affected: 8, "also-affected": 8, unaffected: 7 };

describe("post versions on related deletion", () => {
  it("increments once per affected post across multiple deleted tags and roles, not on retries", () =>
    withDatabase(async (db) => {
      const cache = invalidator();
      await expect(
        destroyTags(db, ["a", "b", "a", "missing"], cache),
      ).resolves.toEqual({ success: true, publicSync: "completed" });
      expect(await versions(db)).toEqual(advanced);
      expect(await db.select().from(schema.postTag)).toEqual([
        { postId: "unaffected", tagId: "keep", type: TagType.ACTOR },
      ]);
      await destroyTags(db, ["a", "b"], cache);
      await destroyTags(db, [], cache);
      expect(await versions(db)).toEqual(advanced);
      expect(cache.invalidate).toHaveBeenCalledTimes(3);
    }));
  it("rolls back tag deletion and revision together and never invalidates", () =>
    withDatabase(async (db, client) => {
      await client.execute(
        "CREATE TRIGGER reject_tag_delete BEFORE DELETE ON tag BEGIN SELECT RAISE(ABORT, 'test deletion rejected'); END",
      );
      const cache = invalidator();
      await expect(destroyTags(db, ["a", "b"], cache)).rejects.toThrow();
      expect(await versions(db)).toEqual(original);
      expect(await db.select().from(schema.postTag)).toHaveLength(5);
      expect(await db.select().from(schema.tag)).toHaveLength(3);
      expect(cache.invalidate).not.toHaveBeenCalled();
    }));
});
