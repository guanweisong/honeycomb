import "server-only";
import * as schema from "@/lib/db/schema";
import type { I18n } from "@/lib/i18n/i18n";
import { supportedLanguages } from "@/lib/i18n/i18n";
import { assembleRequiredLocalizedField } from "@/lib/db/translation-values";

export type TagTranslationRow = typeof schema.tagTranslation.$inferSelect;

export function toTagTranslationRows(
  tagId: string,
  name: I18n,
): TagTranslationRow[] {
  return supportedLanguages.map((locale) => ({
    tagId,
    locale,
    name: name[locale],
  }));
}

export function toTagReadRecord(
  row: typeof schema.tag.$inferSelect,
  translations: readonly TagTranslationRow[],
) {
  return {
    ...row,
    name: assembleRequiredLocalizedField(translations, (row) => row.name),
  };
}
