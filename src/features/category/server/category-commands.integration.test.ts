// @vitest-environment node
import type { Client } from "@libsql/client/node";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import {
  createTestDatabaseSnapshot,
  withTestDatabase,
} from "@tests/helpers/local-test-database";
import { aroundEach, beforeAll, describe, expect, it, vi } from "vitest";
import { MultiLangEnum } from "@/lib/i18n/i18n";
import type { Database } from "@/lib/db/db";
import * as schema from "@/lib/db/schema";
import {
  createCategory,
  destroyCategories,
  updateCategory,
} from "@/features/category/server/category-commands";

vi.mock("@/lib/observability/server", () => ({
  observeDbOperation: (
    _name: string,
    _kind: string,
    operation: () => unknown,
  ) => operation(),
}));

const changed = { en: "After", zh: "之后" };
const cache = (state: "completed" | "degraded" = "completed") => ({
  invalidate: vi.fn().mockResolvedValue({ state }),
});

describe("Category update transaction result boundary", () => {
  let snapshot: Uint8Array;
  let client: Client;
  let db: Database;
  let committed: boolean;
  let failTranslationRead: "never" | "always" | "after-commit";
  let translationReadPhases: boolean[];
  let statementBindings: number[];
  let translationInserts: number;

  beforeAll(async () => {
    snapshot = await createTestDatabaseSnapshot(async (client) => {
      const db = drizzle(client, { schema });
      await migrate(db, { migrationsFolder: "drizzle" });
      await db
        .insert(schema.category)
        .values({ id: "subject", path: "before" });
      await db.insert(schema.categoryTranslation).values([
        {
          categoryId: "subject",
          locale: MultiLangEnum.En,
          title: "Before",
          description: "Description",
        },
        {
          categoryId: "subject",
          locale: MultiLangEnum.Zh,
          title: "之前",
          description: "描述",
        },
      ]);
    });
  });

  aroundEach((runTest) =>
    withTestDatabase(async (localClient) => {
      client = localClient;
      committed = false;
      failTranslationRead = "never";
      translationReadPhases = [];
      statementBindings = [];
      translationInserts = 0;
      db = drizzle(client, {
        schema,
        logger: {
          logQuery(query, params) {
            statementBindings.push(params.length);
            if (query.startsWith('insert into "category_translation"'))
              translationInserts++;
            if (
              !query.startsWith("select ") ||
              !query.includes('from "category_translation"')
            )
              return;
            translationReadPhases.push(committed);
            if (
              failTranslationRead === "always" ||
              (failTranslationRead === "after-commit" && committed)
            ) {
              throw new Error("translation read unavailable");
            }
          },
        },
      });
      // Observe the real driver's successful COMMIT, not merely callback completion.
      const transaction = client.transaction.bind(client);
      vi.spyOn(client, "transaction").mockImplementation(async (...args) => {
        const tx = await transaction(...args);
        const commit = tx.commit.bind(tx);
        vi.spyOn(tx, "commit").mockImplementation(async () => {
          await commit();
          committed = true;
        });
        return tx;
      });
      try {
        await runTest();
      } finally {
        vi.restoreAllMocks();
      }
    }, snapshot),
  );

  it("rejects creation and reparenting when the selected parent was deleted", async () => {
    await db
      .insert(schema.category)
      .values({ id: "removed-parent", path: "removed" });
    await client.execute({
      sql: "delete from category where id = ?",
      args: ["removed-parent"],
    });
    const invalidator = cache();
    const error = { code: "BAD_REQUEST", message: "父级分类不存在" };
    await expect(
      createCategory(
        db,
        {
          path: "new-path",
          parent: "removed-parent",
          title: changed,
          description: changed,
        },
        invalidator,
      ),
    ).rejects.toMatchObject(error);
    await expect(
      updateCategory(
        db,
        {
          id: "subject",
          parent: "removed-parent",
        },
        invalidator,
      ),
    ).rejects.toMatchObject(error);
    expect(
      await db
        .select({ id: schema.category.id, parent: schema.category.parent })
        .from(schema.category),
    ).toEqual([{ id: "subject", parent: null }]);
    expect(invalidator.invalidate).not.toHaveBeenCalled();
    expect(committed).toBe(false);
  });

  async function seedDeleteBatch() {
    const ids = Array.from({ length: 1101 }, (_, index) =>
      (index + 1).toString(16).padStart(24, "0"),
    );
    for (let offset = 0; offset < ids.length; offset += 100) {
      await db
        .insert(schema.category)
        .values(
          ids
            .slice(offset, offset + 100)
            .map((id) => ({ id, path: `delete-${id}` })),
        );
    }
    await db
      .insert(schema.category)
      .values({ id: "unselected-child", path: "child", parent: ids[0] });
    await db.insert(schema.categoryTranslation).values({
      categoryId: ids.at(0) ?? "missing",
      locale: MultiLangEnum.En,
      title: "Selected",
      description: "",
    });
    await db.insert(schema.menu).values([
      { id: "menu-late", categoryId: ids[700], power: 0, type: "CATEGORY" },
      { id: "menu-last", categoryId: ids[1100], power: 1, type: "CATEGORY" },
    ]);
    return ids;
  }

  it("deletes a large selection atomically with bounded SQL and one menu revision", async () => {
    const ids = await seedDeleteBatch();
    const invalidator = cache();
    statementBindings = [];
    await expect(destroyCategories(db, ids, invalidator)).resolves.toEqual({
      success: true,
      publicSync: "completed",
    });
    expect(Math.max(...statementBindings)).toBeLessThanOrEqual(999);
    expect(client.transaction).toHaveBeenCalledOnce();
    expect(
      await db.select().from(schema.category).orderBy(schema.category.id),
    ).toMatchObject([
      { id: "subject" },
      { id: "unselected-child", parent: null },
    ]);
    expect(await db.select().from(schema.menuRevision)).toMatchObject([
      { version: 1 },
    ]);
    expect(await db.select().from(schema.menu)).toMatchObject([
      { categoryId: null },
      { categoryId: null },
    ]);
    expect(await db.select().from(schema.categoryTranslation)).toHaveLength(2);
    expect(invalidator.invalidate).toHaveBeenCalledOnce();
  });

  it("rolls back earlier delete chunks and menu revision when a later category has a post", async () => {
    const ids = await seedDeleteBatch();
    await db.insert(schema.user).values({
      id: "author",
      name: "Author",
      email: "author@example.test",
      emailVerified: false,
    });
    await db.insert(schema.post).values({
      id: "post",
      authorId: "author",
      categoryId: ids.at(1100) ?? "missing",
    });
    const invalidator = cache();
    await expect(destroyCategories(db, ids, invalidator)).rejects.toThrow();
    expect(committed).toBe(false);
    expect(client.transaction).toHaveBeenCalledOnce();
    expect(await db.select().from(schema.category)).toHaveLength(1103);
    expect(await db.select().from(schema.menuRevision)).toMatchObject([
      { version: 0 },
    ]);
    expect(
      await db.select().from(schema.menu).orderBy(schema.menu.power),
    ).toMatchObject([{ categoryId: ids[700] }, { categoryId: ids[1100] }]);
    expect(await db.select().from(schema.categoryTranslation)).toHaveLength(3);
    expect(
      (await db.select().from(schema.category)).find(
        ({ id }) => id === "unselected-child",
      )?.parent,
    ).toBe(ids[0]);
    expect(invalidator.invalidate).not.toHaveBeenCalled();
  });

  it("maps database path uniqueness failures without changing the stored record", async () => {
    await db.insert(schema.category).values({ id: "other", path: "taken" });
    const invalidator = cache();
    const duplicate = { code: "BAD_REQUEST", message: "分类路径已经存在" };
    await expect(
      createCategory(
        db,
        { path: "taken", title: changed, description: changed },
        invalidator,
      ),
    ).rejects.toMatchObject(duplicate);
    await expect(
      updateCategory(db, { id: "subject", path: "taken" }, invalidator),
    ).rejects.toMatchObject(duplicate);
    expect(invalidator.invalidate).not.toHaveBeenCalled();
    await expect(
      updateCategory(db, { id: "subject", path: "before" }, invalidator),
    ).resolves.toMatchObject({ id: "subject", path: "before" });
    expect(invalidator.invalidate).toHaveBeenCalledOnce();
  });

  it.each(["completed", "degraded"] as const)(
    "returns the committed multilingual result with %s sync without a post-commit read",
    async (state) => {
      failTranslationRead = "after-commit";
      const invalidator = {
        invalidate: vi.fn(async () => {
          expect(committed).toBe(true);
          return { state };
        }),
      };
      const result = await updateCategory(
        db,
        { id: "subject", title: changed, path: "after" },
        invalidator,
      );
      expect(result).toMatchObject({
        id: "subject",
        title: changed,
        publicSync: state,
        description: { en: "Description", zh: "描述" },
        path: "after",
      });
      expect(committed).toBe(true);
      expect(client.transaction).toHaveBeenCalledOnce();
      expect(translationReadPhases).toEqual([false]);
      expect(invalidator.invalidate).toHaveBeenCalledExactlyOnceWith({
        refreshLayout: true,
        refreshPostDetails: true,
        refreshPostIndex: true,
        refreshSitemap: true,
      });
      failTranslationRead = "never";
      expect(
        await db
          .select()
          .from(schema.categoryTranslation)
          .orderBy(schema.categoryTranslation.locale),
      ).toMatchObject([
        { locale: MultiLangEnum.En, title: "After" },
        { locale: MultiLangEnum.Zh, title: "之后" },
      ]);
    },
  );

  it("updates partial language fields without creating missing rows and batches complete upserts", async () => {
    await client.execute(
      "delete from category_translation where category_id = 'subject' and locale = 'en'",
    );
    const invalidator = cache();
    await expect(
      updateCategory(db, { id: "subject", title: changed }, invalidator),
    ).resolves.toMatchObject({
      title: null,
      description: null,
    });
    expect(translationInserts).toBe(0);
    expect(await db.select().from(schema.categoryTranslation)).toMatchObject([
      { locale: MultiLangEnum.Zh, title: "之后", description: "描述" },
    ]);
    await expect(
      updateCategory(
        db,
        {
          id: "subject",
          title: changed,
          description: { zh: "新描述", en: "New description" },
        },
        invalidator,
      ),
    ).resolves.toMatchObject({
      title: changed,
      description: { zh: "新描述", en: "New description" },
    });
    expect(translationInserts).toBe(1);
    expect(
      await db
        .select()
        .from(schema.categoryTranslation)
        .orderBy(schema.categoryTranslation.locale),
    ).toMatchObject([
      {
        locale: MultiLangEnum.En,
        title: "After",
        description: "New description",
      },
      { locale: MultiLangEnum.Zh, title: "之后", description: "新描述" },
    ]);
  });

  it("rolls back translated changes when assembling the result fails before commit", async () => {
    failTranslationRead = "always";
    const invalidator = cache();
    await expect(
      updateCategory(
        db,
        { id: "subject", title: changed, path: "after" },
        invalidator,
      ),
    ).rejects.toThrow("translation read unavailable");
    expect(translationReadPhases).toEqual([false]);
    expect(client.transaction).toHaveBeenCalledOnce();
    failTranslationRead = "never";
    expect(
      await db
        .select()
        .from(schema.categoryTranslation)
        .orderBy(schema.categoryTranslation.locale),
    ).toMatchObject([
      { locale: MultiLangEnum.En, title: "Before" },
      { locale: MultiLangEnum.Zh, title: "之前" },
    ]);
    expect(await db.select().from(schema.category)).toMatchObject([
      { id: "subject", path: "before" },
    ]);
    expect(committed).toBe(false);
    expect(invalidator.invalidate).not.toHaveBeenCalled();
  });
});
