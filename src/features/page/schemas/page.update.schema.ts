import { hasUpdateFields } from "@/lib/validation/validation";
import { IdSchema } from "@/lib/validation/id.schema";
import {
  PageFieldsSchema,
  PageVersionSchema,
} from "@/features/page/schemas/page.fields.schema";

export const PageUpdateSchema = PageFieldsSchema.partial()
  .extend({ id: IdSchema, expectedVersion: PageVersionSchema })
  .refine(hasUpdateFields, "至少修改一个字段");
