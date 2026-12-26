import { createVersionedDeleteSchema } from "@/lib/validation/delete.batch.schema";

export const PageDeleteSchema = createVersionedDeleteSchema("页面不能重复");
