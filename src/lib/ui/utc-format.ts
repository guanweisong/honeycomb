import { UTCDateMini } from "@date-fns/utc";
import { format as formatDate } from "date-fns";

/** Format UTC dates using native date-fns patterns. */
export const utcFormat = (input: string, pattern: string = "yyyy-MM-dd") => {
  const date = new UTCDateMini(input);
  if (Number.isNaN(date.getTime())) return "";
  return formatDate(date, pattern);
};
