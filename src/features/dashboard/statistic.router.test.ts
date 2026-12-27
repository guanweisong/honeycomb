// @vitest-environment node

import { describe, it, expect, beforeEach, vi } from "vitest";
import { UserLevel } from "@/features/user/types/user.level";
import { PostType } from "@/features/post/types/post.type";
import { getStatistics } from "@/features/dashboard/server/dashboard-queries";
import { statisticRouter } from "@/features/dashboard/router";
import { createMockContext, createMockDb } from "@tests/helpers/test-utils";

// SQL behavior is covered by the dashboard repository tests.
vi.mock("@/features/dashboard/server/dashboard-queries", () => ({
  getStatistics: vi.fn(),
}));

vi.mock("@/lib/db/db", () => ({
  getDb: vi.fn(() => mockDb),
}));

const mockDb = createMockDb();
const statistics = {
  postType: [{ item: PostType.ARTICLE, count: 2 }],
  userType: [],
  commentStatus: [],
  userPost: [],
} satisfies Awaited<ReturnType<typeof getStatistics>>;

describe("Statistic Router", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getStatistics).mockResolvedValue(statistics);
  });

  describe("index procedure", () => {
    it.each([UserLevel.ADMIN, UserLevel.EDITOR, UserLevel.GUEST])(
      "should preserve statistics permission for %s",
      async (level) => {
        const ctx = createMockContext({ id: "1", level }, mockDb);
        const caller = statisticRouter.createCaller(ctx);

        await expect(caller.index()).resolves.toEqual(statistics);
        expect(getStatistics).toHaveBeenCalledExactlyOnceWith(ctx.db);
      },
    );

    it("should throw error for non-authenticated users", async () => {
      const caller = statisticRouter.createCaller(
        createMockContext(null, mockDb),
      );

      await expect(caller.index()).rejects.toMatchObject({
        code: "UNAUTHORIZED",
      });
      expect(getStatistics).not.toHaveBeenCalled();
    });
  });
});
