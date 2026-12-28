// @vitest-environment node
import { join } from "node:path";
import { createClient } from "@libsql/client/node";
import {
  createTestDatabaseSnapshot,
  withTestDatabase,
  applyTestSqlMigrations,
} from "@tests/helpers/local-test-database";
import { drizzle } from "drizzle-orm/libsql";
import { eq } from "drizzle-orm";
import { aroundEach, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/lib/db/schema";
import { PostStatus } from "@/features/post/types/post.status";
import { PageStatus } from "@/features/page/types/page.status";
import { EnableStatus } from "@/lib/validation/enable-status";
import { MultiLangEnum } from "@/lib/i18n/i18n";
import {
  createComment,
  updateComment,
} from "@/features/comment/server/comment-commands";
import { CommentStatus } from "@/features/comment/types/comment.status";
import type { PublicCommentInput } from "@/features/comment/types/comment.insert";
import { createCommentCommandRepository } from "@/features/comment/server/comment-command-repository";
import { MenuType } from "@/features/menu/types/menu.type";
import { createCommentQueryRepository } from "@/features/comment/server/comment-query-repository";
import { listPublicCommentsByRef } from "@/features/comment/server/comment-public-queries";
import { createCommentTargetRepository } from "@/features/comment/server/comment-target-repository";

describe("public comment insertion consistency with real libSQL", () => {
  let snapshot: Uint8Array;
  let competingClient: ReturnType<typeof createClient>;
  let db: ReturnType<typeof drizzle<typeof schema>>;
  let competingDb: typeof db;
  let notifications: number;
  let invalidations: number;
  const metadata = { ip: "203.0.113.10", userAgent: "Browser" };
  const comment = {
    author: "Visitor",
    email: "visitor@example.test",
    content: "new public comment",
  };

  beforeAll(async () => {
    snapshot = await createTestDatabaseSnapshot(async (client) => {
      await applyTestSqlMigrations(client);
      const db = drizzle(client, { schema });
      await db.insert(schema.user).values({
        id: "author",
        name: "Author",
        email: "author@example.test",
      });
      await db.insert(schema.category).values({
        id: "category",
        path: "category",
      });
      await db.insert(schema.categoryTranslation).values([
        {
          categoryId: "category",
          locale: MultiLangEnum.En,
          title: "Category",
          description: "Category",
        },
        {
          categoryId: "category",
          locale: MultiLangEnum.Zh,
          title: "分类",
          description: "分类",
        },
      ]);
      await db.insert(schema.post).values(
        ["post", "other-post", "custom-post"].map((id) => ({
          id,
          authorId: "author",
          categoryId: "category",
          status: PostStatus.PUBLISHED,
          commentStatus: EnableStatus.ENABLE,
        })),
      );
      await db.insert(schema.page).values({
        id: "page",
        authorId: "author",
        status: PageStatus.PUBLISHED,
      });
      await db.insert(schema.pageTranslation).values([
        {
          pageId: "page",
          locale: MultiLangEnum.En,
          title: "Page",
          content: "Page",
        },
        {
          pageId: "page",
          locale: MultiLangEnum.Zh,
          title: "页面",
          content: "页面",
        },
      ]);
      await db.insert(schema.comment).values({
        ...comment,
        id: "parent",
        content: "parent comment",
        postId: "post",
      });
    });
  });

  aroundEach((runTest) =>
    withTestDatabase(async (client, directory) => {
      competingClient = createClient({
        url: `file:${join(directory, "test.db")}`,
      });
      db = drizzle(client, { schema });
      competingDb = drizzle(competingClient, { schema });
      notifications = 0;
      invalidations = 0;
      try {
        await runTest();
      } finally {
        competingClient.close();
      }
    }, snapshot),
  );

  function dependencies(afterRead?: {
    kind: "target" | "parent";
    change: () => Promise<unknown>;
  }) {
    const targetRepository = createCommentTargetRepository(db);
    let interleaved = false;
    async function interleave(kind: "target" | "parent") {
      if (!interleaved && afterRead?.kind === kind) {
        interleaved = true;
        await afterRead.change();
      }
    }
    return {
      repository: createCommentCommandRepository(db),
      targetRepository: {
        findTarget: async (
          target: Parameters<typeof targetRepository.findTarget>[0],
        ) => {
          const snapshot = await targetRepository.findTarget(target);
          await interleave("target");
          return snapshot;
        },
        findParentTarget: async (parentId: string) => {
          const snapshot = await targetRepository.findParentTarget(parentId);
          await interleave("parent");
          return snapshot;
        },
      },
      validateCaptcha: async () => {},
      notify: async () => {
        notifications += 1;
      },
      logNotificationFailure: () => {},
      invalidator: {
        invalidate: async () => {
          invalidations += 1;
          return { state: "completed" as const };
        },
      },
    };
  }

  it.each([MenuType.CATEGORY, MenuType.CUSTOM, MenuType.PAGE])(
    "retains visible comment bodies for %s",
    async (type) => {
      const id =
        type === MenuType.PAGE
          ? "page"
          : type === MenuType.CUSTOM
            ? "custom-post"
            : "post";
      await db.insert(schema.comment).values({
        ...comment,
        id: "visible-comment",
        status: CommentStatus.PUBLISH,
        postId: type === MenuType.CATEGORY ? id : null,
        pageId: type === MenuType.PAGE ? id : null,
        customId: type === MenuType.CUSTOM ? id : null,
      });
      const result = await listPublicCommentsByRef(
        createCommentQueryRepository(db),
        createCommentTargetRepository(db),
        { id, type },
      );
      expect(result.list.some((item) => item.content === comment.content)).toBe(
        true,
      );
    },
  );

  it.each([
    { name: "withdrawn post", type: MenuType.CATEGORY, disable: false },
    { name: "disabled post comments", type: MenuType.CATEGORY, disable: true },
    { name: "withdrawn custom post", type: MenuType.CUSTOM, disable: false },
    { name: "withdrawn page", type: MenuType.PAGE, disable: false },
  ])(
    "does not return text created after the $name gate snapshot",
    async ({ type, disable }) => {
      const isPage = type === MenuType.PAGE;
      const isCustom = type === MenuType.CUSTOM;
      const id = isPage ? "page" : isCustom ? "custom-post" : "post";
      await db.insert(schema.comment).values({
        ...comment,
        id: "snapshot-comment",
        status: CommentStatus.PUBLISH,
        postId: !isPage && !isCustom ? id : null,
        pageId: isPage ? id : null,
        customId: isCustom ? id : null,
      });
      const targetRepository = createCommentTargetRepository(db);
      const result = await listPublicCommentsByRef(
        createCommentQueryRepository(db),
        {
          ...targetRepository,
          findTarget: async (target) => {
            const beforeWithdrawal = await targetRepository.findTarget(target);
            if (isPage) {
              await competingDb
                .update(schema.page)
                .set({ status: PageStatus.DRAFT })
                .where(eq(schema.page.id, id));
            } else {
              await competingDb
                .update(schema.post)
                .set(
                  disable
                    ? { commentStatus: EnableStatus.DISABLE }
                    : { status: PostStatus.DRAFT },
                )
                .where(eq(schema.post.id, id));
            }
            await competingDb
              .update(schema.comment)
              .set({ content: "never-public text" })
              .where(eq(schema.comment.id, "snapshot-comment"));
            return beforeWithdrawal;
          },
        },
        { id, type },
      );
      expect(result).toEqual({ list: [], total: 0 });
    },
  );

  const races = [
    {
      name: "post becomes unpublished",
      mutation: "post-status",
      code: "NOT_FOUND",
    },
    {
      name: "post disables comments",
      mutation: "post-comments",
      code: "FORBIDDEN",
    },
    {
      name: "page becomes unpublished",
      mutation: "page-status",
      code: "NOT_FOUND",
    },
    {
      name: "parent changes target",
      mutation: "parent-target",
      code: "BAD_REQUEST",
    },
    {
      name: "parent is deleted",
      mutation: "parent-delete",
      code: "BAD_REQUEST",
    },
  ] as const;

  it.each(races)(
    "rejects when $name after validation",
    async ({ mutation, code }) => {
      const input: PublicCommentInput = {
        ...comment,
        ...(mutation === "page-status"
          ? { pageId: "page" }
          : { postId: "post" }),
        ...(mutation.startsWith("parent-") ? { parentId: "parent" } : {}),
      };
      const afterRead = {
        kind: mutation.startsWith("parent-")
          ? ("parent" as const)
          : ("target" as const),
        change: async () => {
          switch (mutation) {
            case "post-status":
              return competingDb
                .update(schema.post)
                .set({ status: PostStatus.TO_AUDIT })
                .where(eq(schema.post.id, "post"));
            case "post-comments":
              return competingDb
                .update(schema.post)
                .set({ commentStatus: EnableStatus.DISABLE })
                .where(eq(schema.post.id, "post"));
            case "page-status":
              return competingDb
                .update(schema.page)
                .set({ status: PageStatus.DRAFT })
                .where(eq(schema.page.id, "page"));
            case "parent-target":
              return competingDb
                .update(schema.comment)
                .set({ postId: "other-post" })
                .where(eq(schema.comment.id, "parent"));
            case "parent-delete":
              return competingDb
                .delete(schema.comment)
                .where(eq(schema.comment.id, "parent"));
          }
        },
      };
      await expect(
        createComment(dependencies(afterRead), metadata, input),
      ).rejects.toMatchObject({ code });
      expect(
        await db
          .select()
          .from(schema.comment)
          .where(eq(schema.comment.content, comment.content)),
      ).toEqual([]);
      expect(notifications).toBe(0);
      expect(invalidations).toBe(0);
    },
  );

  it("rejects making a persisted parent comment target ambiguous", async () => {
    await expect(
      competingDb
        .update(schema.comment)
        .set({ pageId: "page" })
        .where(eq(schema.comment.id, "parent")),
    ).rejects.toMatchObject({
      cause: { message: expect.stringMatching(/comment_target_check/i) },
    });
    const [parent] = await db
      .select({ postId: schema.comment.postId, pageId: schema.comment.pageId })
      .from(schema.comment)
      .where(eq(schema.comment.id, "parent"));
    expect(parent).toEqual({ postId: "post", pageId: null });
  });

  it.each([
    { target: { postId: "post", parentId: "parent" }, invalidations: 1 },
    { target: { pageId: "page" }, invalidations: 1 },
    { target: { customId: "custom-post" }, invalidations: 1 },
  ])(
    "preserves valid target semantics for $target",
    async ({ target, invalidations: expectedInvalidations }) => {
      const result = await createComment(dependencies(), metadata, {
        ...comment,
        ...target,
      });
      expect(result.content).toBe("new public comment");
      expect(result).not.toHaveProperty("email");
      const [stored] = await db
        .select()
        .from(schema.comment)
        .where(eq(schema.comment.id, result.id));
      expect(stored).toMatchObject({
        ...metadata,
        ...target,
        status: "PUBLISH",
      });
      expect(notifications).toBe(1);
      expect(invalidations).toBe(expectedInvalidations);
    },
  );

  it.each([
    { target: { pageId: "page" }, other: { customId: "custom-post" } },
    { target: { customId: "custom-post" }, other: { postId: "post" } },
  ])(
    "permits same-target replies but rejects cross-target and missing parents for $target",
    async ({ target, other }) => {
      await db
        .insert(schema.comment)
        .values({
          ...comment,
          ...target,
          id: "typed-parent",
          status: CommentStatus.PUBLISH,
        });
      const created = await createComment(dependencies(), metadata, {
        ...comment,
        ...target,
        parentId: "typed-parent",
      });
      const [stored] = await db
        .select()
        .from(schema.comment)
        .where(eq(schema.comment.id, created.id));
      expect(stored).toMatchObject({ ...target, parentId: "typed-parent" });
      await expect(
        createComment(dependencies(), metadata, {
          ...comment,
          ...other,
          parentId: "typed-parent",
        }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      await expect(
        createComment(dependencies(), metadata, {
          ...comment,
          ...target,
          parentId: "missing-parent",
        }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      const rows = await db.select().from(schema.comment);
      expect(rows).toHaveLength(3);
      expect(notifications).toBe(1);
      expect(invalidations).toBe(1);
    },
  );

  it("rejects the second moderation write when both administrators read the old status", async () => {
    await db
      .update(schema.comment)
      .set({ status: CommentStatus.TO_AUDIT })
      .where(eq(schema.comment.id, "parent"));
    const { promise: bothRead, resolve: releaseReaders } =
      Promise.withResolvers<void>();
    const { promise: firstWrite, resolve: releaseSecondWrite } =
      Promise.withResolvers<void>();
    let readers = 0;
    function racingRepository(database: typeof db) {
      const repository = createCommentCommandRepository(database);
      return {
        findStatus: async (id: string) => {
          const status = await repository.findStatus(id);
          readers += 1;
          if (readers === 2) releaseReaders();
          await bothRead;
          return status;
        },
        update: async (...args: Parameters<typeof repository.update>) => {
          if (args[0].status === CommentStatus.RUBBISH) await firstWrite;
          try {
            return await repository.update(...args);
          } finally {
            if (args[0].status === CommentStatus.BAN) releaseSecondWrite();
          }
        },
      };
    }
    const invalidator = dependencies().invalidator;
    const results = await Promise.allSettled([
      updateComment(
        racingRepository(db),
        { id: "parent", status: CommentStatus.BAN },
        invalidator,
      ),
      updateComment(
        racingRepository(competingDb),
        { id: "parent", status: CommentStatus.RUBBISH, content: "stale edit" },
        invalidator,
      ),
    ]);
    expect(results[0].status).toBe("fulfilled");
    expect(results[1]).toMatchObject({
      status: "rejected",
      reason: { code: "CONFLICT" },
    });
    const [stored] = await db
      .select()
      .from(schema.comment)
      .where(eq(schema.comment.id, "parent"));
    expect(stored).toMatchObject({
      status: CommentStatus.BAN,
      content: "parent comment",
    });
    expect(invalidations).toBe(1);
  });

  it("reports a comment deleted after the moderation read as not found", async () => {
    const repository = createCommentCommandRepository(db);
    const interleavedRepository = {
      ...repository,
      findStatus: async (id: string) => {
        const status = await repository.findStatus(id);
        await competingDb
          .delete(schema.comment)
          .where(eq(schema.comment.id, id));
        return status;
      },
    };
    await expect(
      updateComment(
        interleavedRepository,
        { id: "parent", status: CommentStatus.BAN },
        dependencies().invalidator,
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(invalidations).toBe(0);
  });

  it("preserves same-status, legal serial transitions and content-only writes", async () => {
    const repository = createCommentCommandRepository(db);
    const invalidator = dependencies().invalidator;
    await updateComment(
      repository,
      { id: "parent", status: CommentStatus.PUBLISH },
      invalidator,
    );
    await updateComment(
      repository,
      { id: "parent", status: CommentStatus.BAN },
      invalidator,
    );
    await updateComment(
      repository,
      { id: "parent", status: CommentStatus.PUBLISH },
      invalidator,
    );
    const result = await updateComment(
      repository,
      { id: "parent", content: "edited" },
      invalidator,
    );
    expect(result).toMatchObject({
      status: CommentStatus.PUBLISH,
      content: "edited",
    });
    expect(invalidations).toBe(4);
  });
});
