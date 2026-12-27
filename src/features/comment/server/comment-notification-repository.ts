import type {
  NotificationComment,
  NotificationSetting,
} from "@/features/comment/types/comment.notification";
import "server-only";
import {
  toCommentRecord,
  toCommentRelatedRecord,
} from "@/features/comment/server/comment-dto";

import { eq } from "drizzle-orm";
import type { Database } from "@/lib/db/db";
import * as schema from "@/lib/db/schema";
import { observeDbOperation } from "@/lib/observability/server";
import { getSetting } from "@/features/setting/server/setting-queries";

const relatedTitle = {
  columns: { id: true },
  with: { translations: { columns: { locale: true, title: true } } },
} as const;

export function createCommentNotificationRepository(db: Database) {
  return {
    async getComment(id: string): Promise<NotificationComment | undefined> {
      const comment = await observeDbOperation(
        "comment.notification.detail",
        "select",
        () =>
          db.query.comment.findFirst({
            where: eq(schema.comment.id, id),
            with: { post: relatedTitle, page: relatedTitle },
          }),
      );
      if (!comment) return undefined;
      return {
        ...toCommentRecord(comment),
        post: toCommentRelatedRecord(comment.post),
        page: toCommentRelatedRecord(comment.page),
      };
    },
    async getSetting(): Promise<NotificationSetting | undefined> {
      const setting = await getSetting(db);
      return setting ? { siteName: setting.siteName } : undefined;
    },
  };
}

export type CommentNotificationRepository = ReturnType<
  typeof createCommentNotificationRepository
>;
