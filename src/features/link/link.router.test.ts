// @vitest-environment node

import type * as schema from "@/lib/db/schema";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { linkRouter } from "@/features/link/router";
import { EnableStatus } from "@/lib/validation/enable-status";
import { TEST_IDS } from "@tests/helpers/test-constants";
import {
  createAdminUser,
  createGuestUser,
  createMockContext,
  createMockDb,
} from "@tests/helpers/test-utils";

// 模拟数据库及相关模块。
vi.mock("@/lib/db/db", () => ({
  getDb: vi.fn(() => mockDb),
}));

vi.mock("@/lib/cache/next-public-content-invalidator", () => ({
  publicContentInvalidator: {
    invalidate: vi.fn().mockResolvedValue({ state: "completed" as const }),
  },
}));

vi.mock("@/lib/db/query/query-builders", () => ({
  buildDrizzleWhere: vi.fn(() => ({})),
  buildDrizzleOrderBy: vi.fn(() => ({})),
}));

const mockDb = createMockDb();

describe("Link Router", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("index procedure", () => {
    it("rejects unauthenticated callers from adminIndex", async () => {
      const caller = linkRouter.createCaller(createMockContext(null, mockDb));

      await expect(caller.adminIndex({ page: 1, limit: 10 })).rejects.toThrow(
        "UNAUTHORIZED",
      );
    });

    it("should return link list", async () => {
      const mockLinks = [
        {
          id: TEST_IDS.ID_1,
          name: "Link 1",
          url: "https://example1.com",
          logo: "https://example1.com/logo.png",
          status: EnableStatus.ENABLE,
          createdAt: "2026-01-02T03:04:05.000Z",
          description: null,
          updatedAt: null,
        },
        {
          id: TEST_IDS.ID_2,
          name: "Link 2",
          url: "https://example2.com",
          logo: "https://example2.com/logo.png",
          status: EnableStatus.ENABLE,
          createdAt: "2026-01-02T03:04:05.000Z",
          description: null,
          updatedAt: null,
        },
      ] satisfies (typeof schema.link.$inferSelect)[];
      const mockCount = [{ count: "2" }];

      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.orderBy.mockReturnValueOnce(mockDb);
      mockDb.limit.mockReturnValueOnce(mockDb);
      mockDb.offset.mockResolvedValueOnce(mockLinks);

      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockResolvedValueOnce(mockCount);

      const caller = linkRouter.createCaller(createMockContext(null, mockDb));

      const result = await caller.index({ page: 1, limit: 10 });

      expect(result).toEqual({
        list: mockLinks,
        total: 2,
      });
      expect(result.list[0]).toEqual({
        id: TEST_IDS.ID_1,
        name: "Link 1",
        url: "https://example1.com",
        logo: "https://example1.com/logo.png",
        status: EnableStatus.ENABLE,
        description: null,
        createdAt: "2026-01-02T03:04:05.000Z",
        updatedAt: null,
      });
    });
  });

  describe("create procedure", () => {
    it("should create link with admin permissions", async () => {
      const newLink = {
        id: TEST_IDS.ID_3,
        name: "New Link",
        url: "https://example3.com",
        logo: "https://example3.com/logo.png",
        description: null,
        createdAt: "2026-01-02T03:04:05.000Z",
        updatedAt: null,
        status: EnableStatus.ENABLE,
      } satisfies typeof schema.link.$inferSelect;

      mockDb.insert.mockReturnValueOnce(mockDb);
      mockDb.values.mockReturnValueOnce(mockDb);
      mockDb.returning.mockResolvedValueOnce([newLink]);

      const caller = linkRouter.createCaller(
        createMockContext(createAdminUser(TEST_IDS.ID_1), mockDb),
      );

      const result = await caller.create({
        name: "New Link",
        url: "https://example3.com",
        logo: "https://example3.com/logo.png",
        status: EnableStatus.ENABLE,
      });

      expect(result).toEqual({ ...newLink, publicSync: "completed" });
    });
  });

  describe("destroy procedure", () => {
    it("should delete links with admin permissions", async () => {
      mockDb.delete.mockReturnValueOnce(mockDb);
      mockDb.where.mockResolvedValueOnce(undefined);

      const caller = linkRouter.createCaller(
        createMockContext(createAdminUser(TEST_IDS.ID_1), mockDb),
      );

      const result = await caller.destroy({
        ids: [TEST_IDS.ID_1, TEST_IDS.ID_2],
      });

      expect(result).toEqual({ success: true, publicSync: "completed" });
    });
  });

  describe("update procedure", () => {
    it("should update link with admin permissions", async () => {
      const updatedLink = {
        id: TEST_IDS.ID_1,
        name: "Updated Link",
        url: "https://example-updated.com",
        logo: "https://example-updated.com/logo.png",
        description: null,
        createdAt: "2026-01-02T03:04:05.000Z",
        updatedAt: null,
        status: EnableStatus.ENABLE,
      } satisfies typeof schema.link.$inferSelect;

      mockDb.update.mockReturnValueOnce(mockDb);
      mockDb.set.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.returning.mockResolvedValueOnce([updatedLink]);

      const caller = linkRouter.createCaller(
        createMockContext(createAdminUser(TEST_IDS.ID_1), mockDb),
      );

      const result = await caller.update({
        id: TEST_IDS.ID_1,
        name: "Updated Link",
        url: "https://example-updated.com",
        logo: "https://example-updated.com/logo.png",
        status: EnableStatus.ENABLE,
      });

      expect(result).toEqual({ ...updatedLink, publicSync: "completed" });
    });

    it("should throw error for non-admin users", async () => {
      const caller = linkRouter.createCaller(
        createMockContext(createGuestUser(TEST_IDS.ID_2), mockDb),
      );

      await expect(
        caller.update({
          id: TEST_IDS.ID_1,
          name: "Updated Link",
          url: "https://example-updated.com",
          logo: "https://example-updated.com/logo.png",
          status: EnableStatus.ENABLE,
        }),
      ).rejects.toThrow();
    });
  });
});
