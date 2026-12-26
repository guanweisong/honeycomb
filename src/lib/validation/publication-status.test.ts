// @vitest-environment node

import { describe, expect, it } from "vitest";
import { PostStatus } from "@/features/post/types/post.status";
import { PageStatus } from "@/features/page/types/page.status";
import { assertPublicationStatusChange } from "@/lib/validation/publication-status";

describe.each([
  {
    name: "page" as const,
    statuses: PageStatus,
    invalidStatusCode: "INVALID_PAGE_STATUS",
    withdrawalMessage: "只有已发布页面可以撤回",
  },
  {
    name: "post" as const,
    statuses: PostStatus,
    invalidStatusCode: "INVALID_POST_STATUS",
    withdrawalMessage: "只有已发布文章可以撤回",
  },
])(
  "$name publication rules",
  ({ name, statuses, invalidStatusCode, withdrawalMessage }) => {
    const transition = (
      id: string,
      current: PageStatus | PostStatus,
      next?: PageStatus | PostStatus,
    ) => assertPublicationStatusChange(id, current, next, statuses, name);

    it.each([statuses.DRAFT, statuses.TO_AUDIT])("publishes %s", (status) => {
      expect(() =>
        transition(`${name}-1`, status, statuses.PUBLISHED),
      ).not.toThrow();
    });

    it("withdraws a published record and accepts a same-state patch", () => {
      expect(() =>
        transition(`${name}-1`, statuses.PUBLISHED, statuses.DRAFT),
      ).not.toThrow();
      expect(() =>
        transition(`${name}-1`, statuses.PUBLISHED, statuses.PUBLISHED),
      ).not.toThrow();
      expect(() => transition(`${name}-1`, statuses.TO_AUDIT)).not.toThrow();
    });

    it("rejects withdrawal from an unpublished record", () => {
      expect(() =>
        transition(`${name}-1`, statuses.TO_AUDIT, statuses.DRAFT),
      ).toThrow(
        expect.objectContaining({
          code: "INVALID_STATE_TRANSITION",
          message: withdrawalMessage,
        }),
      );
    });

    it("rejects an unsupported status and a blank ID for a transition", () => {
      expect(() => transition(" ", statuses.DRAFT, statuses.TO_AUDIT)).toThrow(
        expect.objectContaining({ code: invalidStatusCode }),
      );
      expect(() => transition(" ", statuses.DRAFT, statuses.PUBLISHED)).toThrow(
        "聚合标识不能为空",
      );
    });
  },
);
