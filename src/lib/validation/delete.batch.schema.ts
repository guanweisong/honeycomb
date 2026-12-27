import { IdSchema } from "@/lib/validation/id.schema";
import { z } from "zod";
import { MAX_BATCH_SIZE } from "@/lib/validation/resource-limits";
import { VersionSchema } from "@/lib/validation/version.schema";

/**
 * 批量删除操作的数据验证 schema。
 *
 * 此 schema 用于验证批量删除请求的主体。
 * 它要求请求体是一个包含 `ids` 字段的对象，
 * 且 `ids` 字段必须是一个由符合 `IdSchema` 规范的 ID 组成的数组。
 */
export const DeleteBatchSchema = z.object({
  ids: IdSchema.array().min(1).max(MAX_BATCH_SIZE),
});

/** 版本化内容删除共享请求结构；各资源保留自己的重复项提示。 */
export function createVersionedDeleteSchema(duplicateMessage: string) {
  return z.strictObject({
    items: z
      .array(z.strictObject({ id: IdSchema, expectedVersion: VersionSchema }))
      .min(1)
      .max(MAX_BATCH_SIZE)
      .refine(
        (items) => new Set(items.map(({ id }) => id)).size === items.length,
        duplicateMessage,
      ),
  });
}
