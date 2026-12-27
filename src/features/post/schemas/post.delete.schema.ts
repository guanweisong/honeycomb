import { createVersionedDeleteSchema } from "@/lib/validation/delete.batch.schema";

export const PostDeleteSchema = createVersionedDeleteSchema("文章不能重复");
