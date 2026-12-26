import "server-only";

import { count, eq, sql } from "drizzle-orm";
import type { Database } from "@/lib/db/db";
import * as schema from "@/lib/db/schema";
import { CommentStatus } from "@/features/comment/types/comment.status";
import { PostType } from "@/features/post/types/post.type";
import { UserLevel } from "@/features/user/types/user.level";
import { observeDbOperation } from "@/lib/observability/server";

export async function getStatistics(db: Database) {
  const countByValues = async <T extends string>(
    values: readonly T[],
    table: typeof schema.post | typeof schema.user | typeof schema.comment,
    column:
      | typeof schema.post.type
      | typeof schema.user.level
      | typeof schema.comment.status,
    operation: Parameters<typeof observeDbOperation>[0],
  ) => {
    const rows = await observeDbOperation(operation, "select", () =>
      db
        .select({ item: column, count: count().as("count") })
        .from(table)
        .groupBy(column),
    );
    const counts = new Map(
      rows.map((row) => [row.item, Number(row.count) || 0]),
    );
    return values.map((item) => ({ item, count: counts.get(item) ?? 0 }));
  };
  const postCounts = db
    .select({
      authorId: schema.post.authorId,
      count: count().as("count"),
    })
    .from(schema.post)
    .groupBy(schema.post.authorId)
    .as("post_counts");
  const [postType, userType, commentStatus, userList] = await Promise.all([
    countByValues(
      Object.values(PostType),
      schema.post,
      schema.post.type,
      "statistics.posts-by-type",
    ),
    countByValues(
      Object.values(UserLevel),
      schema.user,
      schema.user.level,
      "statistics.users-by-level",
    ),
    countByValues(
      Object.values(CommentStatus),
      schema.comment,
      schema.comment.status,
      "statistics.comments-by-status",
    ),
    observeDbOperation("statistics.posts-by-author", "select", () =>
      db
        .select({
          id: schema.user.id,
          name: schema.user.name,
          count: sql<number>`coalesce(${postCounts.count}, 0)`.mapWith(Number),
        })
        .from(schema.user)
        .leftJoin(postCounts, eq(schema.user.id, postCounts.authorId)),
    ),
  ]);
  return {
    postType,
    userType,
    commentStatus,
    userPost: userList.map((user) => ({
      item: user.name ?? user.id,
      count: Number(user.count) || 0,
    })),
  };
}
