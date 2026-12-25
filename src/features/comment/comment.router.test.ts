// @vitest-environment node

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { commentRouter } from "@/features/comment/router";
import { CommentStatus } from "@/features/comment/types/comment.status";
import { TEST_IDS } from "@tests/helpers/test-constants";
import {
  asMockDatabase,
  createAdminUser,
  createGuestUser,
  createMockContext,
  createMockDb,
  resetMockDb,
} from "@tests/helpers/test-utils";
import { PostStatus } from "@/features/post/types/post.status";
import { EnableStatus } from "@/lib/validation/enable-status";
import * as schema from "@/lib/db/schema";
import { MultiLangEnum } from "@/lib/i18n/i18n";
import * as clientIp from "@/lib/http/client-ip.server";
import * as commandRepositories from "@/features/comment/server/comment-command-repository";

const mockInvalidatePublicContent = vi.hoisted(() => vi.fn());

vi.mock("@/lib/cache/next-public-content-invalidator", () => ({
  publicContentInvalidator: {
    invalidate: (...args: unknown[]) => mockInvalidatePublicContent(...args),
  },
}));

// 模拟数据库及相关模块。
vi.mock("@/lib/db/db", () => ({
  getDb: vi.fn(() => mockDb),
}));

vi.mock("@/env/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/env/server")>()),
  getUpstashEnv: () => undefined,
}));

vi.mock("@/lib/security/validate-captcha", () => ({
  validateCaptcha: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/features/comment/notifications/comment-email", () => ({
  sendCommentEmail: vi.fn().mockResolvedValue(undefined),
}));

import { validateCaptcha } from "@/lib/security/validate-captcha";
import { sendCommentEmail } from "@/features/comment/notifications/comment-email";

const mockDb = createMockDb();

describe("Comment Router", () => {
  afterEach(() => vi.unstubAllEnvs());

  beforeEach(() => {
    vi.clearAllMocks();
    mockInvalidatePublicContent.mockResolvedValue({ state: "completed" });
    resetMockDb(mockDb);
  });

  describe("create procedure", () => {
    it("rejects replies whose parent belongs to another resource", async () => {
      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.limit.mockResolvedValueOnce([
        {
          id: TEST_IDS.ID_1,
          status: PostStatus.PUBLISHED,
          commentStatus: EnableStatus.ENABLE,
        },
      ]);
      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.limit.mockResolvedValueOnce([
        {
          postId: TEST_IDS.ID_2,
          pageId: null,
          customId: null,
        },
      ]);
      const caller = commentRouter.createCaller(
        createMockContext(null, mockDb),
      );

      await expect(
        caller.create({
          author: "Test User",
          content: "Reply",
          email: "test@example.com",
          captchaToken: "valid-captcha",
          postId: TEST_IDS.ID_1,
          parentId: TEST_IDS.ID_2,
        }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      expect(mockDb.insert).not.toHaveBeenCalled();
      expect(sendCommentEmail).not.toHaveBeenCalled();
      expect(mockInvalidatePublicContent).not.toHaveBeenCalled();
    });

    it("should create comment with captcha validation", async () => {
      const createRepository =
        commandRepositories.createCommentCommandRepository;
      const guardedCreates = vi.fn();
      const repositorySpy = vi
        .spyOn(commandRepositories, "createCommentCommandRepository")
        .mockImplementation((db) => {
          const repository = createRepository(db);
          return {
            ...repository,
            createIfTargetMatches: (...args) => {
              guardedCreates(...args);
              return repository.createIfTargetMatches(...args);
            },
          };
        });
      const newComment = {
        id: TEST_IDS.ID_1,
        author: "Test User",
        content: "New Comment",
        email: "test@example.com",
        ip: "203.0.113.10",
        userAgent: "Sensitive Browser",
        postId: TEST_IDS.ID_1,
        parentId: null,
        status: CommentStatus.PUBLISH,
        createdAt: "2026-10-01T00:00:00.000Z",
        updatedAt: null,
        site: null,
        pageId: null,
        customId: null,
      } satisfies typeof schema.comment.$inferSelect;

      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.limit.mockResolvedValueOnce([
        {
          id: TEST_IDS.ID_1,
          status: PostStatus.PUBLISHED,
          commentStatus: EnableStatus.ENABLE,
        },
      ]);

      mockDb.insert.mockReturnValueOnce(mockDb);
      mockDb.values.mockReturnValueOnce(mockDb);
      mockDb.returning.mockResolvedValueOnce([newComment]);

      // 模拟获取已创建评论及关联数据的第二次查询。
      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockResolvedValueOnce([
        { ...newComment, post: { id: TEST_IDS.ID_1 }, page: null },
      ]);

      // Comment translations are read after the initial notification row.
      mockDb.where.mockResolvedValueOnce([
        { locale: MultiLangEnum.En, title: "Post" },
        { locale: MultiLangEnum.Zh, title: "文章" },
      ] satisfies Pick<
        typeof schema.postTranslation.$inferSelect,
        "locale" | "title"
      >[]);
      const translations = [
        {
          settingId: TEST_IDS.ID_2,
          locale: MultiLangEnum.En,
          siteName: "Test site",
          siteSubName: null,
          siteSignature: null,
          siteCopyright: null,
        },
        {
          settingId: TEST_IDS.ID_2,
          locale: MultiLangEnum.Zh,
          siteName: "测试站点",
          siteSubName: null,
          siteSignature: null,
          siteCopyright: null,
        },
      ] satisfies (typeof schema.settingTranslation.$inferSelect)[];

      const findFirst = vi.fn().mockResolvedValue({
        id: TEST_IDS.ID_2,
        singletonKey: 1,
        version: 0,
        siteRecordNo: null,
        siteRecordUrl: null,
        createdAt: null,
        updatedAt: null,
        translations,
      });
      const context = {
        ...createMockContext(null, mockDb),
        db: asMockDatabase({
          ...mockDb,
          query: { ...mockDb.query, setting: { findFirst } },
        }),
      };
      vi.stubEnv("TRUSTED_PROXY_HOPS", "2");
      context.header.set("x-forwarded-for", "203.0.113.10, 10.0.0.1");
      context.header.set("user-agent", "Sensitive Browser");
      const resolveClientIp = vi.spyOn(clientIp, "getClientIp");
      const caller = commentRouter.createCaller(context);

      const result = await caller.create({
        content: "New Comment",
        author: "Test User",
        email: "test@example.com",
        captchaToken: "valid-captcha",
        postId: TEST_IDS.ID_1,
      });

      expect(validateCaptcha).toHaveBeenCalledWith("valid-captcha");
      expect(sendCommentEmail).toHaveBeenCalledExactlyOnceWith({
        setting: { siteName: { en: "Test site", zh: "测试站点" } },
        currentComment: {
          ...newComment,
          post: { id: TEST_IDS.ID_1, title: { en: "Post", zh: "文章" } },
          page: null,
        },
      });
      expect(result).toBeDefined();
      expect(result).not.toHaveProperty("email");
      expect(result).not.toHaveProperty("ip");
      expect(result).not.toHaveProperty("userAgent");
      expect(resolveClientIp).toHaveBeenCalledOnce();
      resolveClientIp.mockRestore();
      expect(guardedCreates).toHaveBeenCalledWith(
        expect.objectContaining({
          ip: "203.0.113.10",
          userAgent: "Sensitive Browser",
        }),
        expect.objectContaining({ postId: TEST_IDS.ID_1 }),
        expect.objectContaining({ status: PostStatus.PUBLISHED }),
      );
      repositorySpy.mockRestore();
      expect(mockInvalidatePublicContent).toHaveBeenCalledWith({
        contents: [{ id: TEST_IDS.ID_1, type: "post" }],
        refreshLayout: true,
      });
    });
  });

  describe("update procedure", () => {
    it("should update comment with admin permissions", async () => {
      const updatedComment = {
        id: TEST_IDS.ID_1,
        content: "Updated Comment",
        status: CommentStatus.PUBLISH,
      };

      mockDb.update.mockReturnValueOnce(mockDb);
      mockDb.set.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.returning.mockResolvedValueOnce([
        { ...updatedComment, id: TEST_IDS.ID_1 },
      ]);

      const caller = commentRouter.createCaller(
        createMockContext(createAdminUser("1"), mockDb),
      );

      const result = await caller.update({
        id: TEST_IDS.ID_1,
        content: "Updated Comment",
      });

      expect(result).toEqual({ ...updatedComment, publicSync: "completed" });
      expect(mockDb.update).toHaveBeenCalledWith(expect.any(Object));
      expect(mockInvalidatePublicContent).toHaveBeenCalledWith({
        refreshLayout: true,
      });
    });

    it("should throw UNAUTHORIZED error for non-admin users", async () => {
      const caller = commentRouter.createCaller(
        createMockContext(createGuestUser("2"), mockDb),
      );

      await expect(
        caller.update({
          id: TEST_IDS.ID_1,
          content: "Updated Comment",
        }),
      ).rejects.toThrow();
    });
  });

  describe("destroy procedure", () => {
    it("should delete comments with admin permissions", async () => {
      mockDb.delete.mockReturnValueOnce(mockDb);
      mockDb.where.mockResolvedValueOnce(undefined);

      const caller = commentRouter.createCaller(
        createMockContext(createAdminUser("1"), mockDb),
      );

      const result = await caller.destroy({
        ids: [TEST_IDS.ID_1, TEST_IDS.ID_2],
      });

      expect(result).toEqual({ success: true, publicSync: "completed" });
      expect(mockDb.delete).toHaveBeenCalledWith(expect.any(Object));
      expect(mockInvalidatePublicContent).toHaveBeenCalledWith({
        refreshLayout: true,
      });
    });

    it("should throw UNAUTHORIZED error for non-admin users", async () => {
      const caller = commentRouter.createCaller(
        createMockContext(createGuestUser("2"), mockDb),
      );

      await expect(
        caller.destroy({
          ids: [TEST_IDS.ID_1, TEST_IDS.ID_2],
        }),
      ).rejects.toThrow();
    });
  });
});
