import { z } from "zod";
import { hasUpdateFields } from "@/lib/validation/validation";
import { IdSchema } from "@/lib/validation/id.schema";
import { CommentStatus } from "@/features/comment/types/comment.status";
import {
  CommentAuthorSchema,
  CommentContentSchema,
  CommentEmailSchema,
  CommentSiteSchema,
} from "@/features/comment/schemas/comment.fields.schema";

/**
 * 更新评论状态的数据验证 schema。
 */
export const CommentUpdateSchema = z
  .object({
    id: IdSchema,
    author: CommentAuthorSchema.optional(),
    content: CommentContentSchema.optional(),
    email: CommentEmailSchema.optional(),
    site: CommentSiteSchema,
    status: z.nativeEnum(CommentStatus).optional(),
  })
  .strict()
  .refine(hasUpdateFields, "至少修改一个字段");
