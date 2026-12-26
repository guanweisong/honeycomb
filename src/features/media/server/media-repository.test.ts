// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";
import { asMockDatabase, createMockDb } from "@tests/helpers/test-utils";
import * as schema from "@/lib/db/schema";
import { createMediaRepository } from "@/features/media/server/media-repository";
import type { UploadIntent } from "@/features/media/server/upload-intent";
import { mediaRow } from "@tests/helpers/media-registration";

vi.mock("@/lib/observability/server", () => ({
  observeDbOperation: vi.fn(
    async (_name: string, _kind: string, operation: () => unknown) =>
      operation(),
  ),
}));
vi.mock("@/env/client", () => ({
  clientEnv: { NEXT_PUBLIC_ASSET_URL: "https://assets.test" },
}));

describe("media repository persistence", () => {
  beforeEach(() => vi.clearAllMocks());

  it("media authorization does not create provisional records", async () => {
    const db = createMockDb();
    db.limit.mockResolvedValue([{ level: "ADMIN", status: "ENABLE" }]);
    await createMediaRepository(asMockDatabase(db)).authorizeUpload("author");
    expect(db.transaction).toHaveBeenCalledOnce();
    expect(db.insert).not.toHaveBeenCalled();
  });

  it.each([
    { returned: true, expectedReads: 2 },
    { returned: false, expectedReads: 3 },
  ])(
    "registers or recovers the winning row (returning=$returned)",
    async ({ returned, expectedReads }) => {
      const db = createMockDb();
      const row = mediaRow();
      const intent: UploadIntent = {
        id: row.id,
        actorId: "author",
        name: row.name,
        size: row.size,
        type: "image/png",
        sha256: "a".repeat(64),
        version: 1,
        uploadKey: "temporary/a.png",
        expiresAt: 2_000_000_000_000,
      };
      db.limit
        .mockResolvedValueOnce([{ level: "ADMIN", status: "ENABLE" }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([row]);
      db.returning.mockResolvedValue(returned ? [row] : []);
      await expect(
        createMediaRepository(asMockDatabase(db)).insertRegistered(
          intent,
          returned ? row.key : "media/losing.png",
          {
            size: row.size,
            type: "image/png",
            width: 1,
            height: 1,
            color: null,
          },
          "author",
        ),
      ).resolves.toEqual(row);
      expect(db.returning).toHaveBeenCalledOnce();
      expect(db.limit).toHaveBeenCalledTimes(expectedReads);
      expect(db.transaction).toHaveBeenCalledOnce();
    },
  );

  it("media deletion runs storage before physical row deletion in one transaction", async () => {
    const db = createMockDb();
    const targets = [mediaRow()];
    db.select.mockImplementation((projection?: object) => ({
      from: (table: object) => {
        if (table === schema.user && projection && "level" in projection) {
          const read = createMockDb();
          read.limit.mockResolvedValue([{ level: "ADMIN", status: "ENABLE" }]);
          return read;
        }
        if (table === schema.media && !projection)
          return { where: vi.fn().mockResolvedValue(targets) };
        {
          const read = createMockDb();
          read.limit.mockResolvedValue([]);
          return read;
        }
      },
    }));
    const remove = vi.fn(async () => {
      expect(db.delete).not.toHaveBeenCalled();
    });
    await createMediaRepository(asMockDatabase(db)).deleteWithStorage(
      targets.map((row) => row.id),
      "author",
      remove,
    );
    expect(remove).toHaveBeenCalledWith(targets);
    expect(db.delete).toHaveBeenCalledWith(schema.media);
    expect(db.update).not.toHaveBeenCalled();
    expect(db.transaction).toHaveBeenCalledOnce();
  });
});
