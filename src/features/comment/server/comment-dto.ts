import { CommentStatus } from "@/features/comment/types/comment.status";
import { parseEnumValue } from "@/lib/db/value-validation";
import type * as schema from "@/lib/db/schema";
import type { PublicCommentSource } from "@/features/comment/server/comment-public-dto";
import type {
  CommentRecord,
  CommentRelatedRecord,
} from "@/features/comment/types/comment.read-model";
import { assembleLocalizedField } from "@/lib/db/translation-values";
import type { MultiLangEnum } from "@/lib/i18n/i18n";

export function parseCommentStatus(status: unknown): CommentStatus | null {
  return status === null
    ? null
    : parseEnumValue(status, Object.values(CommentStatus), "comment.status");
}

export function toCommentRelatedRecord(
  record: {
    id: string;
    translations: Array<{ locale: MultiLangEnum; title: string | null }>;
  } | null,
): CommentRelatedRecord | null {
  return record
    ? {
        id: record.id,
        title: assembleLocalizedField(record.translations, (row) => row.title),
      }
    : null;
}

export function toCommentRecord(
  comment: typeof schema.comment.$inferSelect,
): CommentRecord {
  return {
    id: comment.id,
    author: comment.author,
    content: comment.content,
    site: comment.site,
    email: comment.email,
    parentId: comment.parentId,
    postId: comment.postId,
    pageId: comment.pageId,
    customId: comment.customId,
    status: parseCommentStatus(comment.status),
    createdAt: comment.createdAt,
    updatedAt: comment.updatedAt,
    userAgent: comment.userAgent,
    ip: comment.ip,
  };
}

export function toPublicCommentSource(
  comment: Pick<
    typeof schema.comment.$inferSelect,
    | "id"
    | "author"
    | "content"
    | "site"
    | "email"
    | "parentId"
    | "status"
    | "createdAt"
  >,
): PublicCommentSource {
  return {
    id: comment.id,
    author: comment.author,
    content: comment.content,
    site: comment.site,
    email: comment.email,
    parentId: comment.parentId,
    status: parseCommentStatus(comment.status),
    createdAt: comment.createdAt,
  };
}
