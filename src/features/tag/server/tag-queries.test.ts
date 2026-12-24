// @vitest-environment node
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { expect, it, vi } from "vitest";
import { withTestDatabase } from "@tests/helpers/local-test-database";
import * as schema from "@/lib/db/schema";
import { MultiLangEnum } from "@/lib/i18n/i18n";
import { getTagDetail } from "./tag-queries";

vi.mock("@/lib/observability/server", () => ({
  observeDbOperation: (_name: string, _kind: string, run: () => unknown) =>
    run(),
}));

it("reads both localized names in one SQL query and returns null for a missing ID", async () => {
  await withTestDatabase(async (client) => {
    const statements: string[] = [];
    const db = drizzle(client, {
      schema,
      logger: { logQuery: (query) => statements.push(query) },
    });
    await migrate(db, { migrationsFolder: "drizzle" });
    await db.insert(schema.tag).values({ id: "subject" });
    await db.insert(schema.tagTranslation).values([
      { tagId: "subject", locale: MultiLangEnum.En, name: "Example" },
      { tagId: "subject", locale: MultiLangEnum.Zh, name: "示例" },
    ]);
    statements.length = 0;
    expect(await getTagDetail(db, "subject")).toEqual({
      id: "subject",
      name: { en: "Example", zh: "示例" },
    });
    expect(statements).toHaveLength(1);
    expect(statements[0]).not.toContain("count(");
    statements.length = 0;
    expect(await getTagDetail(db, "missing")).toBeNull();
    expect(statements).toHaveLength(1);
  });
});
