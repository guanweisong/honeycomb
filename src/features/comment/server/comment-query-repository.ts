import type { CommentListInput } from "@/features/comment/types/comment.query";
import "server-only";
import { CommentStatus } from "@/features/comment/types/comment.status";
import { PostStatus } from "@/features/post/types/post.status";
import { EnableStatus } from "@/lib/validation/enable-status";
import { PageStatus } from "@/features/page/types/page.status";
import type { CommentTargetReference } from "@/features/comment/types/comment.target";
import { repositoryPaginationDefaults } from "@/lib/validation/pagination";
import {
  toCommentRecord,
  toCommentRelatedRecord,
  toPublicCommentSource,
} from "@/features/comment/server/comment-dto";
import {
  buildPublicCommentTree,
  toPublicComment,
} from "@/features/comment/server/comment-public-dto";

import { and, asc, count, desc, eq, inArray, or, type SQL } from "drizzle-orm";
import type { Database } from "@/lib/db/db";
import * as schema from "@/lib/db/schema";
import { observeDbOperation } from "@/lib/observability/server";
import {
  buildDrizzleOrderBy,
  buildDrizzleWhere,
} from "@/lib/db/query/query-builders";
import type { CommentListItem } from "@/features/comment/types/comment.read-model";

export function createCommentQueryRepository(db: Database) {
  return {
    async list(
      input: CommentListInput,
      visibility: "ALL" | "PUBLISHED_ONLY" = "ALL",
    ) {
      const {
        page = repositoryPaginationDefaults.page,
        limit = repositoryPaginationDefaults.limit,
        sortField,
        sortOrder,
        ...rest
      } = input;
      let where = buildDrizzleWhere(schema.comment, rest, ["status"]);
      if (visibility === "PUBLISHED_ONLY") {
        const publishedPosts = db
          .select({ id: schema.post.id })
          .from(schema.post)
          .where(eq(schema.post.status, PostStatus.PUBLISHED));
        const publishedPages = db
          .select({ id: schema.page.id })
          .from(schema.page)
          .where(eq(schema.page.status, PageStatus.PUBLISHED));
        // 先限制目标再分页和计数，避免通过评论、标题或总数读取未发布内容。
        where = and(
          where,
          or(
            inArray(schema.comment.postId, publishedPosts),
            inArray(schema.comment.pageId, publishedPages),
            inArray(schema.comment.customId, publishedPosts),
          ),
        );
      }
      const orderBy = buildDrizzleOrderBy(
        schema.comment,
        sortField,
        sortOrder,
        repositoryPaginationDefaults.sortField,
      );
      const relatedTitle = {
        columns: { id: true },
        with: { translations: { columns: { locale: true, title: true } } },
      } as const;
      const [comments, countRows] = await Promise.all([
        observeDbOperation("comment.service.list", "select", () =>
          db.query.comment.findMany({
            where,
            orderBy,
            limit,
            offset: (page - 1) * limit,
            with: {
              post: relatedTitle,
              page: relatedTitle,
              customPost: {
                ...relatedTitle,
                columns: { id: true, status: true },
              },
            },
          }),
        ),
        observeDbOperation("comment.service.count", "select", () =>
          db
            .select({ count: count().as("count") })
            .from(schema.comment)
            .where(where),
        ),
      ]);
      const list: CommentListItem[] = comments.map((comment) => ({
        ...toCommentRecord(comment),
        post: toCommentRelatedRecord(comment.post),
        page: toCommentRelatedRecord(comment.page),
        custom: toCommentRelatedRecord(
          visibility === "ALL" ||
            comment.customPost?.status === PostStatus.PUBLISHED
            ? (comment.customPost ?? null)
            : null,
        ),
      }));
      return { list, total: countRows[0]?.count ?? 0 };
    },
    async listPublic(input: CommentTargetReference) {
      let where: SQL | undefined = inArray(schema.comment.status, [
        CommentStatus.PUBLISH,
        CommentStatus.BAN,
      ]);
      // Recheck visibility in the same SQL snapshot as the comment bodies.
      // The earlier policy gate supplies the stable NOT_FOUND/FORBIDDEN errors,
      // but cannot authorize text edited after a concurrent withdrawal.
      if (input.type === "page") {
        const visibleTarget = db
          .select({ id: schema.page.id })
          .from(schema.page)
          .where(
            and(
              eq(schema.page.id, input.id),
              eq(schema.page.status, PageStatus.PUBLISHED),
            ),
          );
        where = and(
          where,
          eq(schema.comment.pageId, input.id),
          inArray(schema.comment.pageId, visibleTarget),
        );
      } else {
        const visibleTarget = db
          .select({ id: schema.post.id })
          .from(schema.post)
          .where(
            and(
              eq(schema.post.id, input.id),
              eq(schema.post.status, PostStatus.PUBLISHED),
              eq(schema.post.commentStatus, EnableStatus.ENABLE),
            ),
          );
        const targetColumn =
          input.type === "post"
            ? schema.comment.postId
            : schema.comment.customId;
        where = and(
          where,
          eq(targetColumn, input.id),
          inArray(targetColumn, visibleTarget),
        );
      }
      const result = await observeDbOperation(
        "comment.service.public-list",
        "select",
        () =>
          db.query.comment.findMany({
            columns: {
              id: true,
              author: true,
              content: true,
              site: true,
              email: true,
              parentId: true,
              status: true,
              createdAt: true,
            },
            where,
            orderBy: [asc(schema.comment.createdAt), desc(schema.comment.id)],
          }),
      );
      const list = buildPublicCommentTree(
        result.map(toPublicCommentSource).map(toPublicComment),
      );
      // 此查询不分页；计数保留建树前的屏蔽评论与孤儿回复。
      return { list, total: result.length };
    },
  };
}

export type CommentQueryRepository = ReturnType<
  typeof createCommentQueryRepository
>;
