import "server-only";

import { supportedLanguages } from "@/lib/i18n/i18n";

const EMPTY_DETAIL_ID_PLACEHOLDER = "__no-published-detail__";

export async function getPublishedPostDetailStaticParams() {
  const [{ getDb }, { listPublishedPostSitemapEntries }] = await Promise.all([
    import("@/lib/db/db"),
    import("@/features/post/server/post-queries"),
  ]);
  const db = getDb();

  return getLocalizedDetailStaticParams((page, limit) =>
    listPublishedPostSitemapEntries(db, page, limit),
  );
}

export async function getPublishedPageDetailStaticParams() {
  const [{ getDb }, { listPublishedPageSitemapEntries }] = await Promise.all([
    import("@/lib/db/db"),
    import("@/features/page/server/page-queries"),
  ]);
  const db = getDb();

  return getLocalizedDetailStaticParams((page, limit) =>
    listPublishedPageSitemapEntries(db, page, limit),
  );
}

/**
 * Prerender the most recently updated published detail in both languages.
 * Other IDs are generated on demand using ISR. Cache Components requires at least one generated param, so an
 * invalid placeholder keeps an empty blog buildable and is rejected by the
 * detail route's existing ID validation.
 */
export async function getLocalizedDetailStaticParams(
  listPublishedEntries: (
    page: number,
    limit: number,
  ) => Promise<Array<{ id: string }>>,
) {
  const [entry] = await listPublishedEntries(1, 1);
  return supportedLanguages.map((locale) => ({
    locale,
    id: entry?.id ?? EMPTY_DETAIL_ID_PLACEHOLDER,
  }));
}
