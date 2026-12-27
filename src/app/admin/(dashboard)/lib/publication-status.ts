import { StatusBadgeTone } from "@/components/StatusBadge";
import type { PostStatus } from "@/features/post/types/post.status";
import type { PageStatus } from "@/features/page/types/page.status";

/** 页面和文章共用的后台发布状态展示。 */
const publicationStatusDisplay = {
  PUBLISHED: { label: "已发布", tone: StatusBadgeTone.GREEN },
  DRAFT: { label: "草稿", tone: StatusBadgeTone.GRAY },
  TO_AUDIT: { label: "待审核", tone: StatusBadgeTone.AMBER },
} satisfies Record<
  PageStatus | PostStatus,
  { label: string; tone: StatusBadgeTone }
>;

export const publicationStatusOptions = Object.entries(
  publicationStatusDisplay,
).map(([value, { label }]) => ({ label, value }));

export function getPublicationStatusPresentation(status: string) {
  return Object.hasOwn(publicationStatusDisplay, status)
    ? publicationStatusDisplay[status as keyof typeof publicationStatusDisplay]
    : { label: status, tone: StatusBadgeTone.GRAY };
}
