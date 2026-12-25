// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
import { PostType } from "@/features/post/types/post.type";

const mockNotFound = vi.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});

vi.mock("next/navigation", () => ({
  notFound: () => mockNotFound(),
}));

import {
  assertPostDetail,
  createPostJsonLd,
  getPostTitle,
  handlePostDetailError,
} from "@/app/(blog)/[locale]/archives/[id]/page.utils";

describe("archives page utils", () => {
  beforeEach(() => {
    mockNotFound.mockClear();
  });

  it("throws notFound for missing post detail", () => {
    expect(() => assertPostDetail(null)).toThrow("NEXT_NOT_FOUND");
    expect(mockNotFound).toHaveBeenCalledTimes(1);
  });

  it("returns post detail unchanged", () => {
    const postDetail = { id: "post-id" };

    expect(assertPostDetail(postDetail)).toBe(postDetail);
  });

  it("maps trpc not found errors to notFound", () => {
    expect(() =>
      handlePostDetailError(new TRPCError({ code: "NOT_FOUND" })),
    ).toThrow("NEXT_NOT_FOUND");
    expect(mockNotFound).toHaveBeenCalledTimes(1);
  });

  it("rethrows unexpected errors", () => {
    expect(() => handlePostDetailError(new Error("boom"))).toThrow("boom");
  });

  it("builds localized post titles and JSON-LD data", () => {
    const post = {
      type: PostType.MOVIE,
      title: { zh: "电影" },
      movieTime: "2024-01-01T00:00:00.000Z",
      cover: { url: "https://example.test/cover.webp" },
      excerpt: { zh: "简介" },
    } as const;

    expect(getPostTitle(post, "zh")).toBe("电影 (2024)");
    expect(createPostJsonLd(post, "zh")).toMatchObject({
      "@type": "Movie",
      name: "电影 (2024)",
      image: post.cover.url,
      description: "简介",
    });
  });

  it.each([
    ["2026-01-01T01:02:03+08:00", "电影 (2025)"],
    ["not-a-date", "电影"],
    ["   ", "电影"],
    ["", "电影"],
    [null, "电影"],
  ])("uses the same movie title in metadata for %s", (movieTime, expected) => {
    const post = { type: PostType.MOVIE, title: { zh: "电影" }, movieTime };
    expect(getPostTitle(post, "zh")).toBe(expected);
    expect(createPostJsonLd(post, "zh").name).toBe(expected);
  });

  it("preserves missing localized titles and non-movie quote fallback", () => {
    const movie = { type: PostType.MOVIE, title: { zh: "电影" } };
    expect(getPostTitle({ ...movie, movieTime: "2024-01-01" }, "en")).toBe(
      " (2024)",
    );
    expect(
      getPostTitle({ ...movie, movieTime: "invalid" }, "en"),
    ).toBeUndefined();
    expect(
      getPostTitle(
        { type: PostType.QUOTE, quoteContent: { zh: "引用" } },
        "zh",
      ),
    ).toBe("引用");
  });

  it("does not format an absent movie release date", () => {
    expect(
      getPostTitle({ type: PostType.MOVIE, title: { zh: "电影" } }, "zh"),
    ).toBe("电影");
  });
});
