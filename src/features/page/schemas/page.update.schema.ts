import { VersionSchema } from "@/lib/validation/version.schema";
import { hasUpdateFields } from "@/lib/validation/validation";
import { IdSchema } from "@/lib/validation/id.schema";
import { PageFieldsSchema } from "@/features/page/schemas/page.fields.schema";

export const PageUpdateSchema = PageFieldsSchema.partial()
  .extend({ id: IdSchema, expectedVersion: VersionSchema })
  .refine(hasUpdateFields, "至少修改一个字段");
