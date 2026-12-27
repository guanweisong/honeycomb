// @vitest-environment node

import { expect, it } from "vitest";
import { SQLiteSyncDialect } from "drizzle-orm/sqlite-core";
import { listLinks } from "@/features/link/server/link-operations";
import { asMockDatabase, createMockDb } from "@tests/helpers/test-utils";
import { EnableStatus } from "@/lib/validation/enable-status";

it("searches descriptions without additionally requiring a name match and preserves status", async () => {
  const db = createMockDb();
  db.offset.mockResolvedValue([]);
  db.where.mockReturnValueOnce(db).mockResolvedValueOnce([{ count: 0 }]);
  await listLinks(
    asMockDatabase(db),
    { description: "only-description", status: [EnableStatus.ENABLE] },
    "ALL",
  );
  const query = new SQLiteSyncDialect().sqlToQuery(db.where.mock.calls[0]?.[0]);
  expect(query.sql).toContain('"link"."description" like ?');
  expect(query.sql).not.toContain('"link"."name" like ?');
  expect(query.params).toContain("ENABLE");
  expect(query.params).toContain("%only-description%");
});

it("rejects an unknown persisted link status at the read boundary", async () => {
  const db = createMockDb();
  db.offset.mockResolvedValue([
    {
      id: "link",
      url: "https://example.test",
      name: "Example",
      logo: "https://example.test/logo.png",
      description: null,
      status: "BROKEN",
      createdAt: null,
      updatedAt: null,
    },
  ]);
  db.where.mockReturnValueOnce(db).mockResolvedValueOnce([{ count: 1 }]);

  await expect(listLinks(asMockDatabase(db), {}, "ALL")).rejects.toThrow(
    "Invalid stored link.status",
  );
});

it.each([{ rows: [{ count: 0 }] }, { rows: [] }])(
  "returns zero for an empty link list ($rows)",
  async ({ rows }) => {
    const db = createMockDb();
    db.offset.mockResolvedValue([]);
    db.where.mockReturnValueOnce(db).mockResolvedValueOnce(rows);
    await expect(listLinks(asMockDatabase(db), {}, "ALL")).resolves.toEqual({
      list: [],
      total: 0,
    });
  },
);
