import "server-only";

import { createServerClient } from "@/app/trpc/server";
import { getCachedMetadataSettings } from "@/app/(blog)/lib/metadata-settings";
import {
  isValidListRoute,
  resolveListContext,
} from "@/app/(blog)/[locale]/list/[...slug]/page.utils";
import type { PostListQueryInput } from "@/features/post/types/post.list-query";
import type { PublicPostListResult } from "@/features/post/types/post.read-model";
import { BLOG_LIST_CACHE_TAG } from "@/lib/cache/public-cache-keys";
import { normalizeMultiLangLocale } from "@/lib/i18n/multi-lang";
import type { MultiLangEnum } from "@/lib/i18n/i18n";
import { cacheLife, cacheTag } from "next/cache";

type CachedListPageData =
  | { kind: "not-found" }
  | { kind: "redirect"; href: string }
  | {
      kind: "content";
      locale: MultiLangEnum;
      listResult: PublicPostListResult;
      listHasContent: boolean;
      queryParams: PostListQueryInput;
      siteName?: string | null;
      siteSubName?: string | null;
      type: string;
      typeName: string;
    };

/** Cache the bilingual list projection once for both localized URLs. */
async function getSharedListPageData(slugInput: string[]) {
  "use cache";
  cacheLife("hours");
  cacheTag(BLOG_LIST_CACHE_TAG);

  if (!isValidListRoute(slugInput)) return { kind: "not-found" as const };

  const trpc = await createServerClient({
    requestContext: { requestId: "public-list-cache-fill" },
    skipRequestObservability: true,
  });
  const resolution = await resolveListContext({ slug: slugInput }, trpc);
  if (resolution.kind !== "resolved") return resolution;

  const { queryParams, type, typeName } = resolution.context;
  const [setting, result] = await Promise.all([
    getCachedMetadataSettings(),
    trpc.post.index({ ...queryParams, cursor: null }),
  ]);
  return {
    kind: "content" as const,
    listResult: result,
    listHasContent: result.list.length > 0 || Boolean(result.nextCursor),
    queryParams,
    siteName: setting?.siteName,
    siteSubName: setting?.siteSubName,
    type,
    typeName,
  };
}

/** Localize the already shared data without another database or Redis read. */
export async function getCachedListPageData(
  localeInput: string,
  slugInput: string[],
): Promise<CachedListPageData> {
  const locale = normalizeMultiLangLocale(localeInput);
  const shared = await getSharedListPageData(slugInput);
  if (shared.kind === "not-found") return shared;
  if (shared.kind === "redirect")
    return { ...shared, href: `/${locale}${shared.href}` };
  const { siteName, siteSubName, typeName, ...data } = shared;
  return {
    ...data,
    locale,
    siteName: siteName?.[locale],
    siteSubName: siteSubName?.[locale],
    typeName:
      typeof typeName === "string" ? typeName : (typeName?.[locale] ?? ""),
  };
}
