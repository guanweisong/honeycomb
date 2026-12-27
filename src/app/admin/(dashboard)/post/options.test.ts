// @vitest-environment node

import { describe, expect, it } from "vitest";
import { postTypeOptions } from "@/app/admin/(dashboard)/post/options";
import { PostTypeName } from "@/features/post/types/post.type-name";

describe("post display options", () => {
  it("preserves post type labels and option order", () => {
    expect(PostTypeName).toEqual({
      ARTICLE: "文章",
      MOVIE: "电影",
      PHOTOGRAPH: "画廊",
      QUOTE: "引用",
    });
    expect(postTypeOptions).toEqual([
      { label: "文章", value: "ARTICLE" },
      { label: "电影", value: "MOVIE" },
      { label: "画廊", value: "PHOTOGRAPH" },
      { label: "引用", value: "QUOTE" },
    ]);
  });
});
