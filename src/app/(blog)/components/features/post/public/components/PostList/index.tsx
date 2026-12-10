"use client";

import Image from "next/image";
import useInfiniteQueryPostList from "@/app/(blog)/components/features/post/public/use-post-list";
import React, { JSX, useEffect, useRef, ViewTransition } from "react";
import { Link } from "@/app/(blog)/lib/blog-navigation";
import TextDivider from "@/app/(blog)/components/features/post/public/components/PostList/TextDivider";
import { utcFormat } from "@/lib/ui/utc-format";
import { useLocale, useTranslations } from "next-intl";
import { normalizeMultiLangLocale } from "@/lib/i18n/multi-lang";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { useMounted } from "@/lib/hooks/use-mounted";
import { PostListSkeleton } from "@/app/(blog)/components/features/post/public/components/PostList/Skeleton";
import type {
  PublicPostListItem,
  PublicPostListResult,
} from "@/features/post/types/post.read-model";
import { PostType } from "@/features/post/types/post.type";
import type { PostListQueryInput } from "@/features/post/types/post.list-query";

const PostTypeBgColor = Object.freeze({
  [PostType.ARTICLE]: "bg-green-600",
  [PostType.MOVIE]: "bg-orange-600",
  [PostType.PHOTOGRAPH]: "bg-purple-600",
  [PostType.QUOTE]: "bg-blue-600",
} as const);

/**
 * 文章列表组件的属性接口。
 */
export interface PostListProps {
  /**
   * 查询文章列表的参数。
   */
  queryParams: PostListQueryInput;
  /** Prefetched first-page data from the route response. */
  initialData?: PublicPostListResult;
}

/**
 * 文章列表组件。
 * 用于展示文章列表，支持无限滚动加载更多文章。
 * @param {PostListProps} props - 组件属性。
 * @returns {JSX.Element} 文章列表。
 */
export default function PostList({
  queryParams,
  initialData,
}: PostListProps): JSX.Element {
  const mounted = useMounted();
  const query = useInfiniteQueryPostList(queryParams, initialData, mounted);
  const sentinel = useRef<HTMLDivElement>(null);
  const { isFetching, isError, hasNextPage, fetchNextPage } = query;

  // Observe only after the client query has been enabled for these filters.
  useEffect(() => {
    if (
      !mounted ||
      !sentinel.current ||
      isFetching ||
      isError ||
      !hasNextPage
    ) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void fetchNextPage({ cancelRefetch: false });
        }
      },
      { rootMargin: "300px" },
    );
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [mounted, isFetching, isError, hasNextPage, fetchNextPage]);

  // Keep the prerendered cards in place while the query adopts the first page.
  const initialPages = initialData
    ? { pages: [initialData], pageParams: [null] }
    : undefined;

  return (
    <PostListContent
      {...query}
      data={(mounted ? query.data : undefined) ?? initialPages}
      hasNextPage={
        mounted
          ? hasNextPage || (!query.data && Boolean(initialData?.nextCursor))
          : Boolean(initialData?.nextCursor)
      }
      isFetchingNextPage={mounted && query.isFetchingNextPage}
      isFetching={mounted && isFetching}
      isError={mounted && isError}
      isFetchNextPageError={mounted && query.isFetchNextPageError}
      sentinelRef={sentinel}
    />
  );
}

type PostListQueryState = ReturnType<typeof useInfiniteQueryPostList>;

type PostListContentProps = Pick<
  PostListQueryState,
  | "hasNextPage"
  | "isFetchingNextPage"
  | "isFetching"
  | "isError"
  | "isFetchNextPageError"
> & {
  data: PostListQueryState["data"] | undefined;
  fetchNextPage?: PostListQueryState["fetchNextPage"];
  refetch?: PostListQueryState["refetch"];
  sentinelRef?: React.RefObject<HTMLDivElement | null>;
};

function PostListContent({
  data,
  fetchNextPage,
  refetch,
  hasNextPage,
  isFetchingNextPage,
  isFetching,
  isError,
  isFetchNextPageError,
  sentinelRef,
}: PostListContentProps): JSX.Element {
  const locale = normalizeMultiLangLocale(useLocale());
  const t = useTranslations("PostList");
  const typeTranslations = useTranslations("Search.types");
  const errorTranslations = useTranslations("Error");

  const postList = data?.pages.flatMap((page) => page?.list ?? []) ?? [];
  /**
   * 是否已加载所有文章。
   */
  const isEnd = !hasNextPage && !isError && !isFetching;
  /**
   * 是否正在加载更多文章。
   */
  const isLoadingMore = isFetchingNextPage;

  /**
   * 渲染文章列表中的单个卡片。
   * 根据文章类型显示不同的布局和内容。
   * @param {PublicPostListItem} item - 文章实体。
   * @param {number} index - 文章在列表中的索引。
   * @returns {JSX.Element} 文章卡片。
   */
  const renderCard = (item: PublicPostListItem, index: number): JSX.Element => {
    const isFirstItem = index === 0;
    const movieYear = item.movieTime ? utcFormat(item.movieTime, "YYYY") : "";
    const postType = Object.values(PostType).find((type) => type === item.type);
    return (
      <div className="bg-auto-back-gray/60" key={item.id}>
        {postType !== undefined &&
          postType !== PostType.QUOTE &&
          item.cover?.url &&
          item.cover.width != null &&
          item.cover.height != null && (
            <Link href={`/archives/${item.id}`} className="relative block">
              <ViewTransition name={`postContent-${item.id}`}>
                <Image
                  preload={isFirstItem}
                  src={item.cover?.url ?? ""}
                  alt={item.title?.[locale] ?? ""}
                  width={item.cover.width}
                  height={item.cover.height}
                  sizes="(max-width: 768px) 320px, 846px"
                />
                <span
                  className={cn(
                    "absolute left-2 top-2 text-white text-sm rounded py-0.5 px-1",
                    [PostTypeBgColor[postType]],
                  )}
                >
                  {typeTranslations(postType)}
                </span>
              </ViewTransition>
            </Link>
          )}
        <div className="p-2 lg:px-4 flex-1">
          <ViewTransition name={`postTitle-${item.id}`}>
            <Link
              href={`/archives/${item.id}`}
              className="block text-lg lg:text-base"
            >
              {item.type === PostType.MOVIE && (
                <>
                  {item.title?.[locale]}
                  {movieYear ? ` (${movieYear})` : ""}
                </>
              )}
              {(item.type === PostType.ARTICLE ||
                item.type === PostType.PHOTOGRAPH) && (
                <>{item.title?.[locale]}</>
              )}
              {item.type === PostType.QUOTE && (
                <>
                  “{item.quoteContent?.[locale]}” ——{" "}
                  {item.quoteAuthor?.[locale]}
                </>
              )}
            </Link>
          </ViewTransition>
          {item.excerpt?.[locale] && (
            <Link href={`/archives/${item.id}`}>
              <ViewTransition name={`postExcerpt-${item.id}`}>
                <div className="lg:my-1 lg:text-sm">
                  {item.excerpt?.[locale]}
                </div>
              </ViewTransition>
            </Link>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <div className="flex flex-col gap-4">
        {postList.map((item, index) => renderCard(item, index))}
      </div>
      <div
        ref={sentinelRef}
        data-testid="post-list-sentinel"
        aria-hidden="true"
      />
      {isError && (
        <div className="mt-4 flex flex-col items-center gap-2">
          <p role="alert">{errorTranslations("title")}</p>
          <Button
            type="button"
            variant="outline"
            disabled={isFetching}
            onClick={() => {
              if (isFetchNextPageError) {
                void fetchNextPage?.({ cancelRefetch: false });
              } else {
                void refetch?.();
              }
            }}
          >
            {errorTranslations("tryAgain")}
          </Button>
        </div>
      )}
      {isEnd && <TextDivider text={t("listEnd")} />}
      {isLoadingMore && (
        <PostListSkeleton label={t("loadingMore")} count={2} className="mt-4" />
      )}
    </>
  );
}
