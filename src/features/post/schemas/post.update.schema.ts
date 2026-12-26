import { VersionSchema } from "@/lib/validation/version.schema";
import { z } from "zod";
import { hasUpdateFields } from "@/lib/validation/validation";
import { IdSchema } from "@/lib/validation/id.schema";
import { supportedLanguages, type MultiLangEnum } from "@/lib/i18n/i18n";
import {
  PostFieldsSchema,
  PostRelationPatchSchema,
} from "@/features/post/schemas/post.fields.schema";

export const PostUpdateSchema = PostFieldsSchema.partial()
  .extend(PostRelationPatchSchema.shape)
  .extend({
    id: IdSchema,
    expectedVersion: VersionSchema,
    removeLocales: z
      .array(
        z.enum<readonly `${MultiLangEnum}`[]>(supportedLanguages.toReversed()),
      )
      .max(supportedLanguages.length)
      .refine(
        (locales) => new Set(locales).size === locales.length,
        "删除语言不能重复",
      )
      .optional(),
  })
  .strict()
  .refine(
    (value) =>
      (value.removeLocales ?? []).every((locale) =>
        [
          value.title,
          value.content,
          value.excerpt,
          value.quoteAuthor,
          value.quoteContent,
          value.galleryLocation,
        ].every(
          (field) =>
            field !== null &&
            (field === undefined || !Object.hasOwn(field, locale)),
        ),
      ),
    "不能同时修改和删除同一语言",
  )
  .refine(hasUpdateFields, "至少修改一个字段");
