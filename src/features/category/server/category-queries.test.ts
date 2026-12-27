// @vitest-environment node
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { expect, it, vi } from "vitest";
import { withTestDatabase } from "@tests/helpers/local-test-database";
import * as schema from "@/lib/db/schema";
import { MultiLangEnum } from "@/lib/i18n/i18n";
import { EnableStatus } from "@/lib/validation/enable-status";
import { getCategoryTree, listCategories } from "./category-queries";

vi.mock("@/lib/observability/server", () => ({
  observeDbOperation: (_name: string, _kind: string, run: () => unknown) =>
    run(),
}));

it("loads a complete tree and paginated multilingual matches without separate translation reads", async () => {
  await withTestDatabase(async (client) => {
    const statements: string[] = [];
    const db = drizzle(client, {
      schema,
      logger: { logQuery: (query) => statements.push(query) },
    });
    await migrate(db, { migrationsFolder: "drizzle" });
    await db.insert(schema.category).values([
      { id: "root", path: "root" },
      { id: "child", path: "child", parent: "root" },
      { id: "hidden", path: "hidden", status: EnableStatus.DISABLE },
      { id: "hidden-child", path: "hidden-child", parent: "hidden" },
      { id: "partial", path: "partial" },
    ]);
    const rows = [
      {
        categoryId: "root",
        locale: MultiLangEnum.En,
        title: "Match root",
        description: "Root",
      },
      {
        categoryId: "root",
        locale: MultiLangEnum.Zh,
        title: "根",
        description: "根",
      },
      {
        categoryId: "child",
        locale: MultiLangEnum.En,
        title: "Match child",
        description: "Child",
      },
      {
        categoryId: "child",
        locale: MultiLangEnum.Zh,
        title: "子",
        description: "子",
      },
      {
        categoryId: "hidden",
        locale: MultiLangEnum.En,
        title: "Match hidden",
        description: "Hidden",
      },
      {
        categoryId: "hidden",
        locale: MultiLangEnum.Zh,
        title: "隐藏",
        description: "隐藏",
      },
      {
        categoryId: "partial",
        locale: MultiLangEnum.En,
        title: "No translation",
        description: "Partial",
      },
    ];
    await db.insert(schema.categoryTranslation).values(rows);

    statements.length = 0;
    const page = await listCategories(
      db,
      {
        title: "Match",
        page: 2,
        limit: 1,
        sortField: "path",
        sortOrder: "asc",
      },
      "PUBLIC_ONLY",
    );
    expect(page).toMatchObject({
      list: [
        { id: "root", title: { en: "Match root", zh: "根" }, deepPath: 0 },
      ],
      total: 2,
    });
    expect(statements).toHaveLength(2);

    statements.length = 0;
    expect(await listCategories(db, { title: "Absent" }, "ALL")).toEqual({
      list: [],
      total: 0,
    });
    expect(statements).toHaveLength(2);

    const extra = Array.from({ length: 501 }, (_, index) => ({
      id: `extra-${index}`,
      path: `extra-${index}`,
    }));
    for (let offset = 0; offset < extra.length; offset += 100) {
      await db
        .insert(schema.category)
        .values(extra.slice(offset, offset + 100));
    }
    statements.length = 0;
    const tree = await getCategoryTree(db, "PUBLIC_ONLY");
    expect(tree.total).toBe(504);
    expect(
      tree.list.filter(({ id }) => !id.startsWith("extra-")),
    ).toMatchObject([
      { id: "partial", title: null, description: null, deepPath: 0 },
      { id: "root", title: { en: "Match root", zh: "根" }, deepPath: 0 },
      { id: "child", title: { en: "Match child", zh: "子" }, deepPath: 1 },
    ]);
    expect(statements).toHaveLength(1);
  });
});
