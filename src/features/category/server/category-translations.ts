import "server-only";
import { parseEnumValue } from "@/lib/db/value-validation";
import { EnableStatus } from "@/lib/validation/enable-status";
import type { I18n } from "@/lib/i18n/i18n";
import { supportedLanguages } from "@/lib/i18n/i18n";
import { assembleRequiredLocalizedField } from "@/lib/db/translation-values";
import * as schema from "@/lib/db/schema";

export type CategoryTranslationRow =
  typeof schema.categoryTranslation.$inferSelect;

export function toCategoryTranslationRows(
  categoryId: string,
  title: I18n,
  description: I18n,
): CategoryTranslationRow[] {
  return supportedLanguages.map((locale) => ({
    categoryId,
    locale,
    title: title[locale],
    description: description[locale],
  }));
}

export function toCategoryReadRecord(
  row: typeof schema.category.$inferSelect,
  translations: readonly CategoryTranslationRow[],
) {
  return {
    ...row,
    status: parseEnumValue(
      row.status,
      Object.values(EnableStatus),
      "category.status",
    ),
    title: assembleRequiredLocalizedField(translations, (row) => row.title),
    description: assembleRequiredLocalizedField(
      translations,
      (row) => row.description,
    ),
  };
}
