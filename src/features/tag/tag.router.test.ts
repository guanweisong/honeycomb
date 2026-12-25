// @vitest-environment node

import { describe, it, expect, beforeEach, vi } from "vitest";
import { tagRouter } from "@/features/tag/router";
import * as schema from "@/lib/db/schema";
import { TEST_IDS } from "@tests/helpers/test-constants";
import {
  createAdminUser,
  createGuestUser,
  createMockContext,
  createMockDb,
  resetMockDb,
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

const mockDb = createMockDb();

describe("Tag Router", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetMockDb(mockDb);
  });

  describe("index procedure", () => {
    it("should return tag list with pagination", async () => {
      const mockTags = [
        {
          id: TEST_IDS.ID_1,
          name: { en: "Tag 1", zh: "标签1" },
          createdAt: new Date(),
        },
        {
          id: TEST_IDS.ID_2,
          name: { en: "Tag 2", zh: "标签2" },
          createdAt: new Date(),
        },
      ];
      const mockCount = [{ count: "2" }];

      // 设置标签列表查询的模拟调用链。
      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.orderBy.mockReturnValueOnce(mockDb);
      mockDb.limit.mockReturnValueOnce(mockDb);
      mockDb.offset.mockResolvedValueOnce(mockTags);

      // 设置总数查询的模拟调用。
      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockResolvedValueOnce(mockCount);
      mockDb.where.mockResolvedValueOnce([
        { tagId: TEST_IDS.ID_1, locale: "en", name: "Tag 1" },
        { tagId: TEST_IDS.ID_1, locale: "zh", name: "标签1" },
        { tagId: TEST_IDS.ID_2, locale: "en", name: "Tag 2" },
        { tagId: TEST_IDS.ID_2, locale: "zh", name: "标签2" },
      ]);

      const caller = tagRouter.createCaller(createMockContext(null, mockDb));

      const result = await caller.index({ page: 1, limit: 10 });

      expect(result).toEqual({
        list: mockTags,
        total: 2,
      });
    });

    it("should handle empty tag list", async () => {
      const mockTags: [] = [];
      const mockCount = [{ count: "0" }];

      // 设置空标签列表查询的模拟调用链。
      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.orderBy.mockReturnValueOnce(mockDb);
      mockDb.limit.mockReturnValueOnce(mockDb);
      mockDb.offset.mockResolvedValueOnce(mockTags);

      // 设置总数查询的模拟调用。
      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockResolvedValueOnce(mockCount);

      const caller = tagRouter.createCaller(createMockContext(null, mockDb));

      const result = await caller.index({ page: 1, limit: 10 });

      expect(result).toEqual({
        list: [],
        total: 0,
      });
    });
  });

  describe("create procedure", () => {
    it("should create tag with admin permissions", async () => {
      const newTag = {
        id: TEST_IDS.ID_3,
        name: { en: "New Tag", zh: "新标签" },
      };

      mockDb.insert.mockReturnValueOnce(mockDb);
      mockDb.values.mockReturnValueOnce(mockDb);
      mockDb.returning.mockResolvedValueOnce([newTag]);

      const caller = tagRouter.createCaller(
        createMockContext(createAdminUser(TEST_IDS.ID_1), mockDb),
      );

      const result = await caller.create({
        name: { en: "New Tag", zh: "新标签" },
      });

      expect(result).toEqual({ ...newTag, publicSync: "completed" });
      expect(mockDb.insert).toHaveBeenCalledWith(schema.tag);
    });

    it("should throw FORBIDDEN error for non-admin users", async () => {
      const caller = tagRouter.createCaller(
        createMockContext(createGuestUser(TEST_IDS.ID_2), mockDb),
      );

      await expect(
        caller.create({
          name: { en: "New Tag", zh: "新标签" },
        }),
      ).rejects.toThrow("FORBIDDEN");
    });

    it("should throw UNAUTHORIZED error for unauthenticated users", async () => {
      const caller = tagRouter.createCaller(createMockContext(null, mockDb));

      await expect(
        caller.create({
          name: { en: "New Tag", zh: "新标签" },
        }),
      ).rejects.toThrow("UNAUTHORIZED");
    });
  });

  describe("destroy procedure", () => {
    it("should delete tags with admin permissions", async () => {
      mockDb.delete.mockReturnValueOnce(mockDb);
      mockDb.where.mockResolvedValueOnce(undefined);

      const caller = tagRouter.createCaller(
        createMockContext(createAdminUser(TEST_IDS.ID_1), mockDb),
      );

      const result = await caller.destroy({
        ids: [TEST_IDS.ID_1, TEST_IDS.ID_2],
      });

      expect(result).toEqual({ success: true, publicSync: "completed" });
      expect(mockDb.delete).toHaveBeenCalledWith(schema.tag);
    });

    it("should throw FORBIDDEN error for non-admin users", async () => {
      const caller = tagRouter.createCaller(
        createMockContext(createGuestUser(TEST_IDS.ID_2), mockDb),
      );

      await expect(
        caller.destroy({
          ids: [TEST_IDS.ID_1, TEST_IDS.ID_2],
        }),
      ).rejects.toThrow("FORBIDDEN");
    });
  });

  describe("update procedure", () => {
    it("should update tag with admin permissions", async () => {
      const updatedTag = {
        id: TEST_IDS.ID_1,
        name: { en: "Updated Tag", zh: "更新的标签" },
      };

      mockDb.returning.mockResolvedValueOnce([{ id: TEST_IDS.ID_1 }]);
      mockDb.where.mockReturnValueOnce(mockDb).mockResolvedValueOnce([
        { tagId: TEST_IDS.ID_1, locale: "en", name: "Updated Tag" },
        { tagId: TEST_IDS.ID_1, locale: "zh", name: "更新的标签" },
      ]);

      const caller = tagRouter.createCaller(
        createMockContext(createAdminUser(TEST_IDS.ID_1), mockDb),
      );

      const result = await caller.update({
        id: TEST_IDS.ID_1,
        name: { en: "Updated Tag", zh: "更新的标签" },
      });

      expect(result).toEqual({ ...updatedTag, publicSync: "completed" });
      expect(mockDb.update).toHaveBeenCalledWith(schema.tag);
      expect(mockDb.set).toHaveBeenCalledWith({
        updatedAt: expect.any(String),
      });
    });

    it("should throw FORBIDDEN error for non-admin users", async () => {
      const caller = tagRouter.createCaller(
        createMockContext(createGuestUser(TEST_IDS.ID_2), mockDb),
      );

      await expect(
        caller.update({
          id: TEST_IDS.ID_1,
          name: { en: "Updated Tag", zh: "更新的标签" },
        }),
      ).rejects.toThrow("FORBIDDEN");
    });
  });
});
