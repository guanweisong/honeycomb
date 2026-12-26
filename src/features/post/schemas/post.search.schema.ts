import { z } from "zod";
import { supportedLanguages, type MultiLangEnum } from "@/lib/i18n/i18n";

export const PostSearchInputSchema = z.object({
  query: z.string().trim().min(1).max(100),
  locale: z.enum<readonly `${MultiLangEnum}`[]>(supportedLanguages),
});
