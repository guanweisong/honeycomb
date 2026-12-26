// @vitest-environment node

import { describe, expect, it } from "vitest";
import { StatusBadgeTone } from "@/components/StatusBadge";
import { PostStatus } from "@/features/post/types/post.status";
import { PageStatus } from "@/features/page/types/page.status";
import { publicationStatusToneMap } from "@/app/admin/(dashboard)/lib/publication-status-tone";

describe.each([
  { name: "page", statuses: PageStatus },
  { name: "post", statuses: PostStatus },
])("$name publication badge tones", ({ statuses }) => {
  it("maps the publication lifecycle to badge tones", () => {
    expect(publicationStatusToneMap).toEqual({
      PUBLISHED: StatusBadgeTone.GREEN,
      DRAFT: StatusBadgeTone.GRAY,
      TO_AUDIT: StatusBadgeTone.AMBER,
    });
  });

  it("uses green for published records", () => {
    expect(publicationStatusToneMap[statuses.PUBLISHED]).toBe(
      StatusBadgeTone.GREEN,
    );
  });

  it("uses gray for draft records", () => {
    expect(publicationStatusToneMap[statuses.DRAFT]).toBe(StatusBadgeTone.GRAY);
  });

  it("uses amber for records awaiting audit", () => {
    expect(publicationStatusToneMap[statuses.TO_AUDIT]).toBe(
      StatusBadgeTone.AMBER,
    );
  });
});
