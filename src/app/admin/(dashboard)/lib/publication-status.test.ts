// @vitest-environment node

import { expect, it } from "vitest";
import { StatusBadgeTone } from "@/components/StatusBadge";
import { PostStatus } from "@/features/post/types/post.status";
import { PageStatus } from "@/features/page/types/page.status";
import {
  getPublicationStatusPresentation,
  publicationStatusOptions,
} from "@/app/admin/(dashboard)/lib/publication-status";

it("presents every post and page publication status in the existing order", () => {
  const options = [
    { label: "已发布", value: "PUBLISHED" },
    { label: "草稿", value: "DRAFT" },
    { label: "待审核", value: "TO_AUDIT" },
  ];
  expect(publicationStatusOptions).toEqual(options);
  expect(Object.values(PostStatus)).toEqual(options.map(({ value }) => value));
  expect(Object.values(PageStatus)).toEqual(options.map(({ value }) => value));
  expect(
    options.map(({ value }) => getPublicationStatusPresentation(value)),
  ).toEqual([
    { label: "已发布", tone: StatusBadgeTone.GREEN },
    { label: "草稿", tone: StatusBadgeTone.GRAY },
    { label: "待审核", tone: StatusBadgeTone.AMBER },
  ]);
  expect(getPublicationStatusPresentation("unknown")).toEqual({
    label: "unknown",
    tone: StatusBadgeTone.GRAY,
  });
});
