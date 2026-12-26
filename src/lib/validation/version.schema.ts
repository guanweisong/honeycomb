import { z } from "zod";

/** 非负安全整数版本，用于显式的内容更新和删除。 */
export const VersionSchema = z
  .number()
  .int()
  .min(0)
  .max(Number.MAX_SAFE_INTEGER);
