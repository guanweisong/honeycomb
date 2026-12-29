/**
 * 多语言文本结构类型。
 * 用于在应用边界表示从实体翻译行组装出的中英文内容。
 */

import type { z } from "zod";
import type { PartialLocalizedTextSchema } from "@/lib/i18n/i18n";
import { MultiLangEnum } from "@/lib/i18n/languages";

export type MultiLang = z.infer<typeof PartialLocalizedTextSchema>;

/**
 * 多语言枚举。
 * 定义了支持的语言类型。
 */
export { MultiLangEnum } from "@/lib/i18n/languages";

/** 将外部 locale 字符串收敛到应用支持的语言键。 */
export function normalizeMultiLangLocale(locale: string): MultiLangEnum {
  return locale === MultiLangEnum.Zh ? MultiLangEnum.Zh : MultiLangEnum.En;
}
