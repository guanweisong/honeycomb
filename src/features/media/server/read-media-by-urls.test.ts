// @vitest-environment node

import { describe, expect, it } from "vitest";
import { SQLiteSyncDialect } from "drizzle-orm/sqlite-core";
import { readMediaByUrls } from "@/features/media/server/read-media-by-urls";
import { SQL_ID_CHUNK_SIZE } from "@/lib/db/query/parameter-limits";
import { asMockDatabase, createMockDb } from "@tests/helpers/test-utils";

const dialect = new SQLiteSyncDialect();
describe("bounded media URL reads", () => {
  it("skips empty input without querying", async () => {
    const db = createMockDb();
    expect(
      await readMediaByUrls(
        asMockDatabase(db),
        [],
        "post.service.detail-images",
      ),
    ).toEqual(new Map());
    expect(db.select).not.toHaveBeenCalled();
  });
  it("fails closed before reading rows from a legacy table", async () => {
    const db = createMockDb();
    db.all.mockResolvedValueOnce([{ name: "state" }]);
    await expect(
      readMediaByUrls(
        asMockDatabase(db),
        ["https://cdn.test/old.png"],
        "post.service.detail-images",
      ),
    ).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
    expect(db.select).not.toHaveBeenCalled();
  });

  it("keeps every URL while respecting the SQL binding budget", async () => {
    const db = createMockDb();
    const urls = Array.from(
      { length: SQL_ID_CHUNK_SIZE * 2 + 1 },
      (_, index) => `https://cdn.test/${index}.png`,
    );
    urls.push(urls[0]!);
    const results = ["first", "second", "third"].map((id, index) => ({
      id,
      url: urls[index * SQL_ID_CHUNK_SIZE]!,
      key: id,
      name: "image.png",
      type: "image/png",
      size: 100,
      width: 10,
      height: 10,
      color: null,
      createdAt: null,
      updatedAt: null,
    }));
    // A repeated URL across batches keeps its original position but uses
    // the latest row. Parse only the winning row and strip private extras.
    db.where
      .mockResolvedValueOnce([{ ...results[0], size: "invalid" }])
      .mockResolvedValueOnce([results[1]])
      .mockResolvedValueOnce([
        results[2],
        { ...results[0], privateField: "hidden" },
      ]);
    expect([
      ...(
        await readMediaByUrls(
          asMockDatabase(db),
          urls,
          "post.service.detail-images",
        )
      ).values(),
    ]).toEqual(results);
    const batches = db.where.mock.calls.map(
      ([where]) => dialect.sqlToQuery(where).params,
    );
    expect(batches.map((batch) => batch.length)).toEqual([500, 500, 2]);
    expect(batches.flat()).toEqual(urls);
  });
});
