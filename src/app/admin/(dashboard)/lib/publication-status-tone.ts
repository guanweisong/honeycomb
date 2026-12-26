import { StatusBadgeTone } from "@/components/StatusBadge";
import type { PostStatus } from "@/features/post/types/post.status";
import type { PageStatus } from "@/features/page/types/page.status";

/** 页面和文章发布状态对应的后台徽章颜色。 */
export const publicationStatusToneMap = {
  PUBLISHED: StatusBadgeTone.GREEN,
  DRAFT: StatusBadgeTone.GRAY,
  TO_AUDIT: StatusBadgeTone.AMBER,
} as const satisfies Record<PageStatus | PostStatus, StatusBadgeTone>;
