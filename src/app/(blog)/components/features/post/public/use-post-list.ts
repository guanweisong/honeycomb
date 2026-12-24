import { useInfiniteQuery } from "@tanstack/react-query";
import { trpcClient } from "@/lib/trpc/client/trpc";
import type {
  PostListQueryInput,
  PublicPostCursor,
} from "@/features/post/types/post.list-query";
import type { PublicPostListResult } from "@/features/post/types/post.read-model";

/**
 * 用于无限滚动加载文章列表的 React Query Hook。
 * @param {PostListQueryInput} queryParams - 查询参数。
 * @returns 无限查询结果。
 */
export default function useInfiniteQueryPostList(
  queryParams: PostListQueryInput,
  initialData?: PublicPostListResult,
  enabled = true,
) {
  return useInfiniteQuery({
    enabled,
    queryKey: ["posts", queryParams],
    queryFn: ({
      pageParam,
      signal,
    }: {
      pageParam: PublicPostCursor | null;
      signal: AbortSignal;
    }) =>
      trpcClient.post.index.query(
        { ...queryParams, cursor: pageParam },
        { signal },
      ),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    initialPageParam: null,
    // React Query stamps initial data with the current time; defer seeding
    // until the browser mounts so the list can still be prerendered.
    initialData:
      enabled && initialData
        ? { pages: [initialData], pageParams: [null] }
        : undefined,
    staleTime: 60 * 1000,
    gcTime: typeof window === "undefined" ? Infinity : 10 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}
