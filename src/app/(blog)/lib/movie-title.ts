import { utcFormat } from "@/lib/ui/utc-format";

export function formatMovieTitle(
  title: string | null | undefined,
  movieTime: string | null | undefined,
) {
  const year = movieTime ? utcFormat(movieTime, "yyyy") : "";
  return year ? `${title ?? ""} (${year})` : title;
}
